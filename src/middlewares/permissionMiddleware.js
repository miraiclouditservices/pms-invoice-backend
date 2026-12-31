const { sendError } = require('../utils/responseFormatter');
const { getEffectivePermissionMap } = require('../config/modulePermissions');

const checkPermission = (moduleName, resourceName, action) => {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 'Authentication required', 401, 'UNAUTHORIZED');
    }

    // Platform Owner has full access
    if (req.user.isPlatformAdmin || req.user.primaryRole === 'PLATFORM_OWNER') {
      return next();
    }

    // Organisation Owner has full management within their organisation
    if (req.user.primaryRole === 'ORGANISATION_OWNER') {
      return next();
    }

    // Enforce property scope when the user is assigned to a specific property
    const requestedPropId = req.currentPropertyId || req.headers?.['x-property-id'] || req.query?.propertyId || req.body?.propertyId;
    if (req.user.propertyId && requestedPropId && String(requestedPropId) !== String(req.user.propertyId)) {
      return sendError(
        res,
        'Access Denied: You do not have access to this property.',
        403,
        'PROPERTY_SCOPE_DENIED'
      );
    }

    const modKey = String(moduleName || '').toLowerCase();
    const actKey = String(action || '').toLowerCase();

    // 1. Explicit module-level permissions (configured during user creation / edit)
    if (Array.isArray(req.user.modulePermissions)) {
      const effectiveMap = getEffectivePermissionMap(req.user);
      const allowedActions = effectiveMap.get(modKey);
      if (allowedActions && (allowedActions.has(actKey) || allowedActions.has('manage'))) {
        return next();
      }
      return sendError(
        res,
        `Access Denied: You do not have permission to ${action} ${resourceName} in ${moduleName}`,
        403,
        'FORBIDDEN'
      );
    }

    // 2. Existing RoleAssignment + override evaluation (legacy accounts)
    const assignments = req.user.roleAssignments || [];
    let hasPermission = false;

    for (const assignment of assignments) {
      if (assignment.status !== 'ACTIVE') continue;
      const role = assignment.roleId;
      if (!role || role.status !== 'ACTIVE') continue;

      const permissions = role.permissions || [];
      const match = permissions.find((p) =>
        (p.module === moduleName || p.module === '*') &&
        (p.resource === resourceName || p.resource === '*') &&
        (p.action === action || p.action === 'manage')
      );

      if (match) {
        hasPermission = true;
        break;
      }
    }

    for (const assignment of assignments) {
      for (const override of (assignment.permissionOverrides || [])) {
        if (override.permissionId && override.permissionId.module === moduleName && override.permissionId.action === action) {
          hasPermission = override.granted;
        }
      }
    }

    // 3. Fallback to authoritative role defaults for accounts without explicit RoleAssignment docs
    if (!hasPermission) {
      const effectiveMap = getEffectivePermissionMap(req.user);
      const allowedActions = effectiveMap.get(modKey);
      if (allowedActions && (allowedActions.has(actKey) || allowedActions.has('manage'))) {
        hasPermission = true;
      }
    }

    if (!hasPermission) {
      return sendError(
        res,
        `Access Denied: You do not have permission to ${action} ${resourceName} in ${moduleName}`,
        403,
        'FORBIDDEN'
      );
    }

    next();
  };
};

module.exports = { checkPermission };
