const User = require('../models/User');
const Property = require('../models/Property');
const Role = require('../models/Role');
const UserRoleAssignment = require('../models/UserRoleAssignment');
const { sendSuccess, sendError } = require('../utils/responseFormatter');
const { logAudit } = require('../middlewares/auditMiddleware');
const {
  ROLE_DEFAULT_PERMISSIONS,
  sanitizeModulePermissions,
} = require('../config/modulePermissions');
const {
  SINGLE_PROPERTY_DEFAULT_ROLES,
  normalizePropertyIdList,
} = require('../utils/propertyScope');

const VALID_PRIMARY_ROLES = [
  'PLATFORM_OWNER',
  'ORGANISATION_OWNER',
  'PROPERTY_MANAGER',
  'FINANCE_USER',
  'SECURITY_GUARD',
  'MAINTENANCE_STAFF',
  'RESIDENT',
  'TENANT',
  'COWORKING_MEMBER',
  'VENDOR',
  'VIEWER',
  'TAX_INVOICE_USER',
];

const listUsers = async (req, res) => {
  try {
    const orgId = req.currentOrganisationId || req.user.organisationId;
    const filter = { isDeleted: false };
    if (orgId) filter.organisationId = orgId;
    if (req.query.role) filter.primaryRole = req.query.role;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) {
      filter.$or = [
        { firstName: { $regex: req.query.search, $options: 'i' } },
        { lastName: { $regex: req.query.search, $options: 'i' } },
        { email: { $regex: req.query.search, $options: 'i' } },
        { mobile: { $regex: req.query.search, $options: 'i' } }
      ];
    }

    if (Array.isArray(req.allowedPropertyIds) && req.allowedPropertyIds.length > 0) {
      filter.$and = [
        ...(filter.$and || []),
        {
          $or: [
            { propertyId: { $in: req.allowedPropertyIds } },
            { assignedPropertyIds: { $in: req.allowedPropertyIds } },
          ],
        },
      ];
    }

    const users = await User.find(filter)
      .populate('organisationId', 'name code')
      .populate('propertyId', 'name code propertyType')
      .populate('assignedPropertyIds', 'name code propertyType')
      .sort({ createdAt: -1 });

    return sendSuccess(res, 'Users fetched', users);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const createUser = async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      email,
      mobile,
      password,
      primaryRole,
      organisationId,
      propertyId,
      assignedPropertyIds,
      modulePermissions,
    } = req.body;

    if (!firstName || !lastName || !email) {
      return sendError(res, 'First name, last name, and email are required', 400, 'VALIDATION_ERROR');
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return sendError(res, 'User with this email already exists', 400, 'USER_EXISTS');
    }

    const roleCode = String(primaryRole || 'VIEWER').toUpperCase().trim();
    if (!VALID_PRIMARY_ROLES.includes(roleCode)) {
      return sendError(res, `Invalid role "${roleCode}"`, 400, 'INVALID_ROLE');
    }

    // Prevent non-platform admins from creating Platform Owners
    if (roleCode === 'PLATFORM_OWNER' && !req.user.isPlatformAdmin && req.user.primaryRole !== 'PLATFORM_OWNER') {
      return sendError(res, 'Only Platform Owners can assign the Platform Owner role', 403, 'FORBIDDEN');
    }

    const targetOrgId = req.user.isPlatformAdmin
      ? (organisationId || req.currentOrganisationId || req.user.organisationId)
      : req.user.organisationId;

    // Normalize and strictly validate single vs multi-property assignment
    let requestedPropIds = normalizePropertyIdList(assignedPropertyIds, propertyId);

    // Security guards default to strict single-property assignment
    if (roleCode === 'SECURITY_GUARD' && requestedPropIds.length > 1) {
      requestedPropIds = [requestedPropIds[0]];
    }

    if (SINGLE_PROPERTY_DEFAULT_ROLES.has(roleCode) && requestedPropIds.length === 0) {
      return sendError(
        res,
        `Please assign a property for the ${roleCode.replace(/_/g, ' ')} account.`,
        400,
        'PROPERTY_REQUIRED'
      );
    }

    let validPropIds = [];
    if (requestedPropIds.length > 0) {
      const propDocs = await Property.find({
        _id: { $in: requestedPropIds },
        isDeleted: false,
        ...(targetOrgId ? { organisationId: targetOrgId } : {}),
      }).select('_id');

      if (propDocs.length !== requestedPropIds.length) {
        return sendError(
          res,
          'One or more selected properties do not belong to this organisation',
          400,
          'INVALID_PROPERTY'
        );
      }
      validPropIds = propDocs.map((p) => String(p._id));
    }

    // If caller is scoped to specific properties, enforce subset
    if (Array.isArray(req.allowedPropertyIds) && req.allowedPropertyIds.length > 0) {
      if (validPropIds.length === 0) {
        validPropIds = [req.allowedPropertyIds[0]];
      } else {
        const outsideScope = validPropIds.some((id) => !req.allowedPropertyIds.includes(id));
        if (outsideScope) {
          return sendError(
            res,
            'Access Denied: You cannot assign properties outside your authorised scope',
            403,
            'PROPERTY_SCOPE_DENIED'
          );
        }
      }
    }

    const targetPropId = validPropIds.length > 0 ? validPropIds[0] : null;

    // Validate & clamp module permissions to caller's own authority
    let finalPermissions;
    if (modulePermissions !== undefined) {
      finalPermissions = sanitizeModulePermissions(modulePermissions, req.user);
      if (!finalPermissions || finalPermissions.length === 0) {
        return sendError(
          res,
          'Please select at least one permitted module action before creating the user',
          400,
          'PERMISSIONS_REQUIRED'
        );
      }
    } else {
      finalPermissions = sanitizeModulePermissions(ROLE_DEFAULT_PERMISSIONS[roleCode] || [], req.user) || [];
    }

    const user = await User.create({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: normalizedEmail,
      mobile: mobile ? mobile.trim() : '',
      password: password || 'Password@123',
      primaryRole: roleCode,
      organisationId: targetOrgId || null,
      propertyId: targetPropId,
      assignedPropertyIds: validPropIds,
      modulePermissions: finalPermissions,
      status: 'ACTIVE',
      createdBy: req.user._id,
    });

    // Best-effort RoleAssignment sync for property-scoped RBAC queries
    try {
      const roleDoc = await Role.findOne({ roleCode, isDeleted: false });
      if (roleDoc) {
        await UserRoleAssignment.create({
          userId: user._id,
          roleId: roleDoc._id,
          organisationId: targetOrgId || null,
          propertyIds: validPropIds,
          status: 'ACTIVE',
          assignedBy: req.user._id,
        });
      }
    } catch {
      // non-fatal sync
    }

    await logAudit(req, {
      action: 'CREATE',
      module: 'USER',
      recordId: user._id,
      newData: {
        email: normalizedEmail,
        primaryRole: roleCode,
        propertyId: targetPropId,
        assignedPropertyIds: validPropIds,
        moduleCount: finalPermissions.length,
      },
    });

    return sendSuccess(res, 'User created successfully', user, null, 201);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const updateUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user || user.isDeleted) {
      return sendError(res, 'User not found', 404, 'NOT_FOUND');
    }

    const oldData = user.toObject();
    const updateData = { ...req.body, updatedBy: req.user._id };
    if (updateData.modulePermissions !== undefined) {
      const sanitized = sanitizeModulePermissions(updateData.modulePermissions, req.user);
      if (!sanitized || sanitized.length === 0) {
        return sendError(res, 'Please select at least one permitted module action', 400, 'PERMISSIONS_REQUIRED');
      }
      updateData.modulePermissions = sanitized;
    }
    Object.assign(user, updateData);
    await user.save();

    await logAudit(req, {
      action: 'UPDATE',
      module: 'USER',
      recordId: user._id,
      oldData,
      newData: user.toObject()
    });

    return sendSuccess(res, 'User updated successfully', user);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const changeUserStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { status, updatedBy: req.user._id },
      { new: true }
    );
    if (!user) return sendError(res, 'User not found', 404, 'NOT_FOUND');

    await logAudit(req, {
      action: 'STATUS_CHANGE',
      module: 'USER',
      recordId: user._id,
      newData: { status }
    });

    return sendSuccess(res, `User status updated to ${status}`, user);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password');

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return sendError(res, 'Current password is incorrect', 400, 'INVALID_PASSWORD');
    }

    user.password = newPassword;
    await user.save();

    await logAudit(req, {
      action: 'CHANGE_PASSWORD',
      module: 'USER',
      recordId: user._id
    });

    return sendSuccess(res, 'Password updated successfully');
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

module.exports = {
  listUsers,
  createUser,
  updateUser,
  changeUserStatus,
  changePassword
};
