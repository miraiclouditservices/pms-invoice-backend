const { sendError } = require('../utils/responseFormatter');
const { getAuthorizedPropertyIds, toIdString } = require('../utils/propertyScope');

const tenantMiddleware = (req, res, next) => {
  if (!req.user) {
    return sendError(res, 'Unauthenticated user', 401, 'UNAUTHORIZED');
  }

  // Platform Owners bypass single-tenant scoping if inspecting all orgs,
  // but respect explicit headers/query filters when supplied.
  if (req.user.isPlatformAdmin || req.user.primaryRole === 'PLATFORM_OWNER') {
    req.currentOrganisationId = req.headers['x-organisation-id'] || req.query.organisationId || req.user.organisationId || null;
    req.currentPropertyId = req.headers['x-property-id'] || req.query.propertyId || req.user.propertyId || null;
    req.allowedPropertyIds = null;
    return next();
  }

  // Organisation-level users MUST only access their own organisation
  const userOrgId = req.user.organisationId ? req.user.organisationId.toString() : null;
  const requestedOrgId = req.headers['x-organisation-id'] || req.query.organisationId || req.body?.organisationId;

  if (requestedOrgId && userOrgId && String(requestedOrgId) !== userOrgId) {
    return sendError(res, 'Tenant Isolation Violation: Cross-organisation access is strictly forbidden', 403, 'TENANT_VIOLATION');
  }

  req.currentOrganisationId = userOrgId;

  // Enforce server-side property-level access isolation
  const allowedPropertyIds = Array.isArray(req.user.allowedPropertyIds)
    ? req.user.allowedPropertyIds
    : getAuthorizedPropertyIds(req.user);

  req.allowedPropertyIds = allowedPropertyIds;

  const headerPropId = toIdString(req.headers['x-property-id']);
  const queryPropId = toIdString(req.query.propertyId);
  const bodyPropId = toIdString(req.body?.propertyId);

  if (Array.isArray(allowedPropertyIds) && allowedPropertyIds.length > 0) {
    // Reject any attempt to spoof an unauthorized property via header, query, or body
    const candidates = [headerPropId, queryPropId, bodyPropId].filter(Boolean);
    for (const candidate of candidates) {
      if (!allowedPropertyIds.includes(candidate)) {
        return sendError(
          res,
          'Access Denied: You are not authorized to access data for this property.',
          403,
          'PROPERTY_SCOPE_DENIED'
        );
      }
    }

    // Lock single-property users strictly to their assigned property
    const resolvedPropertyId =
      allowedPropertyIds.length === 1
        ? allowedPropertyIds[0]
        : (headerPropId || queryPropId || bodyPropId || toIdString(req.user.propertyId) || allowedPropertyIds[0]);

    req.currentPropertyId = resolvedPropertyId;

    // Normalize query.propertyId so downstream controllers always scope consistently
    if (allowedPropertyIds.length === 1) {
      if (req.query && typeof req.query === 'object') {
        try {
          req.query.propertyId = resolvedPropertyId;
        } catch {
          // Express 5 read-only query fallback — controllers already read req.currentPropertyId
        }
      }
    }

    return next();
  }

  // Organisation Owners (and unrestricted org-wide accounts) keep full multi-property org visibility
  req.currentPropertyId = headerPropId || queryPropId || bodyPropId || toIdString(req.user.propertyId) || null;
  next();
};

module.exports = { tenantMiddleware };
