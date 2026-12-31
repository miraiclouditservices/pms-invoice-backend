// Shared multi-property authorization helpers used across middlewares and controllers.

const SINGLE_PROPERTY_DEFAULT_ROLES = new Set([
  'SECURITY_GUARD',
  'RESIDENT',
  'TENANT',
  'COWORKING_MEMBER',
  'VENDOR',
]);

const MULTI_PROPERTY_ROLES = new Set([
  'PROPERTY_MANAGER',
  'FINANCE_USER',
  'MAINTENANCE_STAFF',
  'TAX_INVOICE_USER',
  'VIEWER',
]);

const FULL_ORG_ROLES = new Set([
  'PLATFORM_OWNER',
  'ORGANISATION_OWNER',
]);

const toIdString = (val) => {
  if (!val) return null;
  if (typeof val === 'object' && val._id) return String(val._id);
  return String(val);
};

/**
 * Returns:
 * - null if user has unrestricted access within platform (PLATFORM_OWNER) or organisation (ORGANISATION_OWNER)
 *   OR legacy user with no assigned property restrictions.
 * - string[] of allowed Property ObjectId strings if user is strictly scoped.
 */
const getAuthorizedPropertyIds = (user) => {
  if (!user) return [];
  if (user.isPlatformAdmin || FULL_ORG_ROLES.has(user.primaryRole)) {
    return null;
  }

  const ids = new Set();

  if (Array.isArray(user.assignedPropertyIds)) {
    for (const pid of user.assignedPropertyIds) {
      const str = toIdString(pid);
      if (str) ids.add(str);
    }
  }

  const primaryPropId = toIdString(user.propertyId);
  if (primaryPropId) {
    ids.add(primaryPropId);
  }

  // Also include active role assignment property scopes if no explicit user fields exist
  if (ids.size === 0 && Array.isArray(user.roleAssignments)) {
    for (const assignment of user.roleAssignments) {
      if (assignment?.status !== 'ACTIVE') continue;
      if (Array.isArray(assignment.propertyIds)) {
        for (const pid of assignment.propertyIds) {
          const str = toIdString(pid);
          if (str) ids.add(str);
        }
      }
    }
  }

  return ids.size > 0 ? Array.from(ids) : null;
};

const canAccessProperty = (req, targetPropertyId) => {
  if (!req?.user) return false;
  if (req.user.isPlatformAdmin || req.user.primaryRole === 'PLATFORM_OWNER') {
    return true;
  }
  const allowed = Array.isArray(req.allowedPropertyIds)
    ? req.allowedPropertyIds
    : getAuthorizedPropertyIds(req.user);

  if (allowed === null) return true; // org-wide owner or unrestricted legacy account
  const targetStr = toIdString(targetPropertyId);
  if (!targetStr) return false;
  return allowed.includes(targetStr);
};

const assertPropertyAccess = (req, res, targetPropertyId, sendError) => {
  if (!canAccessProperty(req, targetPropertyId)) {
    sendError(
      res,
      'Access Denied: You are not authorized to access data for this property.',
      403,
      'PROPERTY_SCOPE_DENIED'
    );
    return false;
  }
  return true;
};

const normalizePropertyIdList = (input, singleFallback) => {
  const ids = new Set();
  if (Array.isArray(input)) {
    for (const item of input) {
      const str = toIdString(item);
      if (str && str.trim() !== '') ids.add(str.trim());
    }
  }
  const singleStr = toIdString(singleFallback);
  if (singleStr && singleStr.trim() !== '') ids.add(singleStr.trim());
  return Array.from(ids);
};

module.exports = {
  SINGLE_PROPERTY_DEFAULT_ROLES,
  MULTI_PROPERTY_ROLES,
  FULL_ORG_ROLES,
  toIdString,
  getAuthorizedPropertyIds,
  canAccessProperty,
  assertPropertyAccess,
  normalizePropertyIdList,
};
