const Organisation = require('../models/Organisation');
const Property = require('../models/Property');
const User = require('../models/User');
const Subscription = require('../models/Subscription');
const Invoice = require('../models/Invoice');
const AuditLog = require('../models/AuditLog');
const Setting = require('../models/Setting');
const { sendSuccess, sendError } = require('../utils/responseFormatter');
const { logAudit } = require('../middlewares/auditMiddleware');

// Platform Dashboard
const getPlatformDashboard = async (req, res) => {
  try {
    const totalOrganisations = await Organisation.countDocuments({ isDeleted: false });
    const activeOrganisations = await Organisation.countDocuments({ status: 'ACTIVE', isDeleted: false });
    const suspendedOrganisations = await Organisation.countDocuments({ status: 'SUSPENDED', isDeleted: false });
    
    const allProperties = await Property.find({ isDeleted: false });
    const totalProperties = allProperties.length;
    const resProperties = allProperties.filter(p => p.propertyType === 'RESIDENTIAL').length;
    const commProperties = allProperties.filter(p => p.propertyType === 'COMMERCIAL').length;
    const cowProperties = allProperties.filter(p => p.propertyType === 'COWORKING').length;

    const totalUsers = await User.countDocuments({ isDeleted: false });
    const totalSubscriptions = await Subscription.countDocuments({ isDeleted: false });

    // Revenue calculations from paid invoices
    const paidInvoices = await Invoice.find({ paymentStatus: 'PAID', isDeleted: false });
    const monthlyRevenue = paidInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
    
    const pendingInvoices = await Invoice.find({ paymentStatus: { $in: ['PENDING', 'OVERDUE', 'PARTIAL'] }, isDeleted: false });
    const pendingPayments = pendingInvoices.reduce((sum, inv) => sum + (inv.balanceAmount || 0), 0);

    const summaryCards = [
      { title: 'Total Organisations', value: totalOrganisations, prevValue: 2, changePercent: 50, trend: 'up', icon: 'bi-diagram-3', href: '/organisations' },
      { title: 'Active Subscribers', value: activeOrganisations, prevValue: 2, changePercent: 0, trend: 'up', icon: 'bi-check-circle', href: '/organisations' },
      { title: 'Total Properties', value: totalProperties, prevValue: 2, changePercent: 50, trend: 'up', icon: 'bi-building', href: '/properties' },
      { title: 'Platform Users', value: totalUsers, prevValue: 6, changePercent: 33.3, trend: 'up', icon: 'bi-people', href: '/users' },
      { title: 'Monthly SaaS Revenue', value: `₹${monthlyRevenue.toLocaleString()}`, prevValue: `₹${(monthlyRevenue * 0.9).toLocaleString()}`, changePercent: 11.1, trend: 'up', icon: 'bi-cash-coin', href: '/reports' },
      { title: 'Pending Payments', value: `₹${pendingPayments.toLocaleString()}`, prevValue: '₹0', changePercent: 100, trend: 'down', icon: 'bi-clock-history', href: '/reports' }
    ];

    const quickActions = [
      { name: 'Add Organisation', href: '/organisations', icon: 'bi-building-add' },
      { name: 'View Global Users', href: '/users', icon: 'bi-person-lines-fill' },
      { name: 'RBAC Matrix', href: '/roles', icon: 'bi-shield-lock' },
      { name: 'Platform Audit', href: '/reports', icon: 'bi-graph-up' }
    ];

    const charts = {
      orgStatus: {
        labels: ['Active', 'Suspended', 'Trial / Pending'],
        data: [activeOrganisations, suspendedOrganisations, Math.max(0, totalOrganisations - activeOrganisations - suspendedOrganisations)]
      },
      propertyTypes: {
        labels: ['Residential', 'Commercial', 'Co-working'],
        data: [resProperties, commProperties, cowProperties]
      },
      revenueComparison: {
        labels: ['Total Billed', 'Collected', 'Pending'],
        data: [monthlyRevenue + pendingPayments, monthlyRevenue, pendingPayments]
      }
    };

    const recentOrganisations = await Organisation.find({ isDeleted: false })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('subscriptionPlanId', 'planName monthlyPrice');

    const recentActivities = await AuditLog.find()
      .sort({ createdAt: -1 })
      .limit(8);

    return sendSuccess(res, 'Platform dashboard fetched successfully', {
      role: 'PLATFORM_OWNER',
      summaryCards,
      quickActions,
      charts,
      metrics: {
        totalOrganisations,
        activeOrganisations,
        suspendedOrganisations,
        totalProperties,
        totalUsers,
        totalSubscriptions,
        monthlyRevenue,
        pendingPayments
      },
      recentOrganisations,
      recentActivities,
      systemHealth: {
        apiStatus: 'HEALTHY',
        databaseStatus: 'CONNECTED',
        socketStatus: 'ACTIVE',
        uptimeSeconds: Math.floor(process.uptime())
      }
    });
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

// Organisation CRUD for Platform Owner
const listOrganisations = async (req, res) => {
  try {
    const { search, status, type, page = 1, limit = 20 } = req.query;
    const filter = { isDeleted: false };

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
        { contactEmail: { $regex: search, $options: 'i' } }
      ];
    }
    if (status) filter.status = status;
    if (type) filter.type = type;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await Organisation.countDocuments(filter);
    const organisations = await Organisation.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('subscriptionPlanId', 'planName planCode monthlyPrice');

    return sendSuccess(res, 'Organisations fetched', organisations, {
      page: parseInt(page),
      limit: parseInt(limit),
      total
    });
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const getOrganisationById = async (req, res) => {
  try {
    const org = await Organisation.findById(req.params.id)
      .populate('subscriptionPlanId');
    if (!org || org.isDeleted) {
      return sendError(res, 'Organisation not found', 404, 'NOT_FOUND');
    }

    const properties = await Property.find({ organisationId: org._id, isDeleted: false });
    const usersCount = await User.countDocuments({ organisationId: org._id, isDeleted: false });

    return sendSuccess(res, 'Organisation details', {
      organisation: org,
      properties,
      usersCount
    });
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const createOrganisation = async (req, res) => {
  try {
    const orgCode = (req.body.code || '').toUpperCase().trim();
    if (!orgCode) {
      return sendError(res, 'Organisation code is required', 400, 'CODE_REQUIRED');
    }

    const existing = await Organisation.findOne({ code: orgCode });
    if (existing) {
      return sendError(res, 'Organisation with this code already exists', 400, 'CODE_EXISTS');
    }

    const adminEmail = (req.body.adminEmail || req.body.contactEmail || '').toLowerCase().trim();
    if (!adminEmail) {
      return sendError(res, 'Contact / Administrator email is required', 400, 'EMAIL_REQUIRED');
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: adminEmail });
    if (existingUser && existingUser.organisationId) {
      return sendError(res, `A user with email ${adminEmail} is already registered to another organisation`, 400, 'USER_EXISTS');
    }

    // Sanitize plan ID to avoid Mongoose CastError on empty string
    const planId = req.body.subscriptionPlanId && req.body.subscriptionPlanId !== '' && req.body.subscriptionPlanId !== 'null'
      ? req.body.subscriptionPlanId
      : null;

    // 1. Create Organisation
    const org = await Organisation.create({
      name: (req.body.name || '').trim(),
      code: orgCode,
      type: req.body.type || 'RESIDENTIAL',
      primaryContactName: (req.body.primaryContactName || req.body.name || 'Admin').trim(),
      contactEmail: adminEmail,
      contactPhone: (req.body.contactPhone || '').trim(),
      address: req.body.address || '',
      city: req.body.city || '',
      state: req.body.state || '',
      country: req.body.country || 'India',
      pincode: req.body.pincode || '',
      subscriptionPlanId: planId,
      maxProperties: req.body.maxProperties ? Number(req.body.maxProperties) : 5,
      maxUsers: req.body.maxUsers ? Number(req.body.maxUsers) : 100,
      status: req.body.status || 'ACTIVE',
      createdBy: req.user ? req.user._id : null
    });

    // 2. Create / Link Organisation Owner Admin User with proper password
    const passwordToSet = req.body.adminPassword || req.body.password || 'Admin@123';
    const contactName = (req.body.primaryContactName || req.body.name || 'Admin').trim();
    const nameParts = contactName.split(' ');
    const firstName = nameParts[0] || 'Admin';
    const lastName = nameParts.slice(1).join(' ') || 'User';

    let adminUser = existingUser;
    if (adminUser) {
      adminUser.organisationId = org._id;
      adminUser.primaryRole = 'ORGANISATION_OWNER';
      adminUser.status = 'ACTIVE';
      adminUser.password = passwordToSet;
      await adminUser.save();
    } else {
      adminUser = await User.create({
        firstName,
        lastName,
        email: adminEmail,
        mobile: (req.body.contactPhone || '').trim(),
        password: passwordToSet,
        organisationId: org._id,
        primaryRole: 'ORGANISATION_OWNER',
        status: 'ACTIVE',
        isEmailVerified: true,
        isMobileVerified: true,
        createdBy: req.user ? req.user._id : null
      });
    }

    // 3. Create default primary Property so the organisation is immediately functional upon login
    const propName = `${org.name} Main Campus`;
    const propCode = `${orgCode}-MAIN`;
    let defaultProp = await Property.findOne({ organisationId: org._id, code: propCode });
    if (!defaultProp) {
      defaultProp = await Property.create({
        organisationId: org._id,
        name: propName,
        code: propCode,
        propertyType: org.type === 'COMMERCIAL' ? 'COMMERCIAL' : org.type === 'COWORKING' ? 'COWORKING' : 'RESIDENTIAL',
        description: `Primary property campus for ${org.name}`,
        address: org.address || org.city || 'Main Campus',
        city: org.city || 'Hyderabad',
        state: org.state || 'Telangana',
        country: org.country || 'India',
        pincode: org.pincode || '500081',
        propertyEmail: adminEmail,
        propertyPhone: org.contactPhone || '',
        emergencyContact: org.contactPhone || '',
        managerName: contactName,
        managerContact: org.contactPhone || '',
        totalBuiltUpArea: 50000,
        totalBuildings: 1,
        totalFloors: 4,
        operatingHours: '24/7',
        createdBy: adminUser._id
      });
    }

    // Link admin user's propertyId
    adminUser.propertyId = defaultProp._id;
    await adminUser.save();

    // 4. Assign system role if Role collection has ORGANISATION_OWNER
    try {
      const Role = require('../models/Role');
      const UserRoleAssignment = require('../models/UserRoleAssignment');
      const orgRole = await Role.findOne({ roleCode: 'ORGANISATION_OWNER' });
      if (orgRole) {
        await UserRoleAssignment.create({
          userId: adminUser._id,
          roleId: orgRole._id,
          organisationId: org._id,
          propertyIds: [defaultProp._id],
          status: 'ACTIVE',
          assignedBy: req.user ? req.user._id : null
        });
      }
    } catch (e) {
      // non-fatal role assignment
    }

    await logAudit(req, {
      action: 'CREATE',
      module: 'ORGANISATION',
      recordId: org._id,
      newData: {
        organisation: org.toObject(),
        adminEmail: adminUser.email,
        propertyId: defaultProp._id
      }
    });

    return sendSuccess(res, 'Organisation and Admin account created successfully', {
      organisation: org,
      adminUser: {
        _id: adminUser._id,
        email: adminUser.email,
        name: `${adminUser.firstName} ${adminUser.lastName}`,
        primaryRole: adminUser.primaryRole,
        defaultPassword: passwordToSet
      },
      defaultProperty: {
        _id: defaultProp._id,
        name: defaultProp.name,
        code: defaultProp.code
      }
    }, null, 201);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const updateOrganisation = async (req, res) => {
  try {
    const org = await Organisation.findById(req.params.id);
    if (!org || org.isDeleted) {
      return sendError(res, 'Organisation not found', 404, 'NOT_FOUND');
    }

    const oldData = org.toObject();
    const updatePayload = { ...req.body };
    if ('subscriptionPlanId' in updatePayload) {
      if (!updatePayload.subscriptionPlanId || updatePayload.subscriptionPlanId === 'null') {
        updatePayload.subscriptionPlanId = null;
      }
    }
    if (updatePayload.code) {
      updatePayload.code = updatePayload.code.toUpperCase().trim();
    }

    Object.assign(org, updatePayload, { updatedBy: req.user ? req.user._id : null });
    await org.save();

    await logAudit(req, {
      action: 'UPDATE',
      module: 'ORGANISATION',
      recordId: org._id,
      oldData,
      newData: org.toObject()
    });

    return sendSuccess(res, 'Organisation updated successfully', org);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const deleteOrganisation = async (req, res) => {
  try {
    const org = await Organisation.findById(req.params.id);
    if (!org) return sendError(res, 'Organisation not found', 404, 'NOT_FOUND');

    org.isDeleted = true;
    org.status = 'ARCHIVED';
    await org.save();

    await logAudit(req, {
      action: 'DELETE',
      module: 'ORGANISATION',
      recordId: org._id
    });

    return sendSuccess(res, 'Organisation archived successfully');
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

// Subscription Plans
const listSubscriptionPlans = async (req, res) => {
  try {
    const plans = await Subscription.find({ isDeleted: false });
    return sendSuccess(res, 'Subscription plans fetched', plans);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const createSubscriptionPlan = async (req, res) => {
  try {
    const plan = await Subscription.create(req.body);
    return sendSuccess(res, 'Subscription plan created', plan, null, 201);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

// Audit Logs
const listAuditLogs = async (req, res) => {
  try {
    const { module, action, page = 1, limit = 50 } = req.query;
    const filter = {};
    if (module) filter.module = module;
    if (action) filter.action = action;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await AuditLog.countDocuments(filter);
    const logs = await AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    return sendSuccess(res, 'Audit logs fetched', logs, {
      page: parseInt(page),
      limit: parseInt(limit),
      total
    });
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

// Settings
const getPlatformSettings = async (req, res) => {
  try {
    let setting = await Setting.findOne({ organisationId: null });
    if (!setting) {
      setting = await Setting.create({ organisationId: null });
    }
    return sendSuccess(res, 'Platform settings fetched', setting);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const updatePlatformSettings = async (req, res) => {
  try {
    let setting = await Setting.findOne({ organisationId: null });
    if (!setting) {
      setting = await Setting.create({ organisationId: null, ...req.body });
    } else {
      Object.assign(setting, req.body, { updatedBy: req.user._id });
      await setting.save();
    }
    return sendSuccess(res, 'Platform settings updated', setting);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

module.exports = {
  getPlatformDashboard,
  listOrganisations,
  getOrganisationById,
  createOrganisation,
  updateOrganisation,
  deleteOrganisation,
  listSubscriptionPlans,
  createSubscriptionPlan,
  listAuditLogs,
  getPlatformSettings,
  updatePlatformSettings
};
