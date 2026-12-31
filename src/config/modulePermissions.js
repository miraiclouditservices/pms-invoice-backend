// Single source of truth for Mirai PMS modules, supported actions, and role defaults.
// Reused by rbacController, userController, and permissionMiddleware.

const PERMISSION_ACTIONS = ['view', 'create', 'edit', 'delete', 'manage'];

const MODULE_GROUPS = [
  {
    key: 'overview',
    title: 'Overview',
    modules: [
      { key: 'dashboard', label: 'Overview / Dashboard', actions: ['view', 'manage'] },
    ],
  },
  {
    key: 'properties_teams',
    title: 'Properties & Teams',
    modules: [
      { key: 'properties', label: 'Properties', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'users', label: 'Users & Staff', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'roles', label: 'Roles & Permissions', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
    ],
  },
  {
    key: 'towers_spaces',
    title: 'Towers & Spaces',
    modules: [
      { key: 'buildings', label: 'Towers & Wings', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'floors', label: 'Floors', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'units', label: 'Flats & Apartments', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
    ],
  },
  {
    key: 'residents_tenancy',
    title: 'Residents & Tenancy',
    modules: [
      { key: 'occupancies', label: 'Resident Directory', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'allocations', label: 'Flat Allocations', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'residents', label: 'Residents & Owners', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'agreements', label: 'Tenancy Agreements', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
    ],
  },
  {
    key: 'tax_invoices',
    title: 'Tax Invoice Management',
    modules: [
      { key: 'invoice_dashboard', label: 'Invoice Dashboard', actions: ['view'] },
      { key: 'invoices', label: 'All Invoices', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'invoice_create', label: 'Create Invoice', actions: ['create'] },
      { key: 'invoice_customers', label: 'Customers', actions: ['view', 'create', 'edit', 'delete'] },
      { key: 'invoice_payments', label: 'Payment Transactions', actions: ['view', 'manage'] },
      { key: 'invoice_emails', label: 'Email History', actions: ['view', 'create'] },
      { key: 'invoice_settings', label: 'Invoice Settings', actions: ['view', 'edit', 'manage'] },
    ],
  },
  {
    key: 'society_services',
    title: 'Society Services',
    modules: [
      { key: 'bookings', label: 'Clubhouse & Amenities', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'cctv', label: 'CCTV Surveillance', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'billing', label: 'Maintenance Bills & Dues', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'visitors', label: 'Visitor & Maid Passes', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'parking', label: 'Resident Parking Bays', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
    ],
  },
  {
    key: 'society_helpdesk',
    title: 'Society Helpdesk',
    modules: [
      { key: 'complaints', label: 'Complaints & Requests', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'work_orders', label: 'Work Orders', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'assets_amc', label: 'AMC & Assets', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
      { key: 'vendors', label: 'Certified Vendors', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
    ],
  },
  {
    key: 'intelligence_comms',
    title: 'Intelligence & Communications',
    modules: [
      { key: 'reports', label: 'Reports & Analytics', actions: ['view', 'manage'] },
      { key: 'chat', label: 'Live Chat', actions: ['view', 'create', 'manage'] },
      { key: 'notifications', label: 'Notifications', actions: ['view', 'edit', 'manage'] },
      { key: 'settings', label: 'Settings', actions: ['view', 'edit', 'manage'] },
    ],
  },
];

const MODULE_MAP = new Map();
for (const group of MODULE_GROUPS) {
  for (const mod of group.modules) {
    MODULE_MAP.set(mod.key, mod);
  }
}

const buildAllPermissions = () =>
  Array.from(MODULE_MAP.values()).map((m) => ({
    module: m.key,
    actions: [...m.actions],
  }));

const pickModules = (entries) =>
  Object.entries(entries)
    .filter(([modKey]) => MODULE_MAP.has(modKey))
    .map(([modKey, actions]) => {
      const supported = new Set(MODULE_MAP.get(modKey).actions);
      return {
        module: modKey,
        actions: actions.filter((a) => supported.has(a)),
      };
    })
    .filter((entry) => entry.actions.length > 0);

const ROLE_DEFAULT_PERMISSIONS = {
  PLATFORM_OWNER: buildAllPermissions(),
  ORGANISATION_OWNER: buildAllPermissions(),
  PROPERTY_MANAGER: pickModules({
    dashboard: ['view', 'manage'],
    properties: ['view', 'edit'],
    users: ['view', 'create', 'edit'],
    buildings: ['view', 'create', 'edit', 'delete', 'manage'],
    floors: ['view', 'create', 'edit', 'delete', 'manage'],
    units: ['view', 'create', 'edit', 'delete', 'manage'],
    occupancies: ['view', 'create', 'edit', 'delete', 'manage'],
    allocations: ['view', 'create', 'edit', 'delete', 'manage'],
    residents: ['view', 'create', 'edit', 'delete', 'manage'],
    agreements: ['view', 'create', 'edit', 'delete', 'manage'],
    invoice_dashboard: ['view'],
    invoices: ['view', 'create', 'edit'],
    invoice_create: ['create'],
    invoice_customers: ['view', 'create', 'edit'],
    invoice_payments: ['view'],
    invoice_emails: ['view', 'create'],
    bookings: ['view', 'create', 'edit', 'delete', 'manage'],
    cctv: ['view', 'create', 'edit', 'manage'],
    billing: ['view', 'create', 'edit', 'manage'],
    visitors: ['view', 'create', 'edit', 'delete', 'manage'],
    parking: ['view', 'create', 'edit', 'delete', 'manage'],
    complaints: ['view', 'create', 'edit', 'delete', 'manage'],
    work_orders: ['view', 'create', 'edit', 'delete', 'manage'],
    assets_amc: ['view', 'create', 'edit', 'manage'],
    vendors: ['view', 'create', 'edit', 'manage'],
    reports: ['view', 'manage'],
    chat: ['view', 'create', 'manage'],
    notifications: ['view', 'edit', 'manage'],
    settings: ['view', 'edit'],
  }),
  FINANCE_USER: pickModules({
    dashboard: ['view'],
    invoice_dashboard: ['view'],
    invoices: ['view', 'create', 'edit', 'manage'],
    invoice_create: ['create'],
    invoice_customers: ['view', 'create', 'edit'],
    invoice_payments: ['view', 'manage'],
    invoice_emails: ['view', 'create'],
    invoice_settings: ['view', 'edit'],
    billing: ['view', 'create', 'edit', 'manage'],
    agreements: ['view'],
    occupancies: ['view'],
    units: ['view'],
    residents: ['view'],
    reports: ['view', 'manage'],
    notifications: ['view', 'edit'],
    settings: ['view'],
  }),
  TAX_INVOICE_USER: pickModules({
    invoice_dashboard: ['view'],
    invoices: ['view', 'create', 'edit', 'manage'],
    invoice_create: ['create'],
    invoice_customers: ['view', 'create', 'edit', 'delete'],
    invoice_payments: ['view', 'manage'],
    invoice_emails: ['view', 'create'],
    invoice_settings: ['view', 'edit', 'manage'],
  }),
  SECURITY_GUARD: pickModules({
    dashboard: ['view'],
    cctv: ['view'],
    visitors: ['view', 'create', 'edit'],
    parking: ['view', 'edit'],
    chat: ['view', 'create'],
    notifications: ['view', 'edit'],
    settings: ['view'],
  }),
  MAINTENANCE_STAFF: pickModules({
    dashboard: ['view'],
    complaints: ['view', 'edit'],
    work_orders: ['view', 'create', 'edit'],
    assets_amc: ['view', 'edit'],
    vendors: ['view'],
    parking: ['view'],
    chat: ['view', 'create'],
    notifications: ['view', 'edit'],
    settings: ['view'],
  }),
  RESIDENT: pickModules({
    dashboard: ['view'],
    units: ['view'],
    visitors: ['view', 'create'],
    bookings: ['view', 'create'],
    billing: ['view'],
    parking: ['view'],
    complaints: ['view', 'create'],
    chat: ['view', 'create'],
    notifications: ['view'],
    settings: ['view', 'edit'],
  }),
  TENANT: pickModules({
    dashboard: ['view'],
    units: ['view'],
    agreements: ['view'],
    visitors: ['view', 'create'],
    bookings: ['view', 'create'],
    billing: ['view'],
    parking: ['view'],
    complaints: ['view', 'create'],
    chat: ['view', 'create'],
    notifications: ['view'],
    settings: ['view', 'edit'],
  }),
  COWORKING_MEMBER: pickModules({
    dashboard: ['view'],
    units: ['view'],
    bookings: ['view', 'create'],
    billing: ['view'],
    visitors: ['view', 'create'],
    complaints: ['view', 'create'],
    chat: ['view', 'create'],
    notifications: ['view'],
    settings: ['view', 'edit'],
  }),
  VENDOR: pickModules({
    dashboard: ['view'],
    work_orders: ['view', 'edit'],
    vendors: ['view'],
    notifications: ['view'],
    settings: ['view'],
  }),
  VIEWER: pickModules({
    dashboard: ['view'],
    notifications: ['view'],
    settings: ['view'],
  }),
};

// Get the effective permission map for a user (used to cap authority when creating users)
const getEffectivePermissionMap = (user) => {
  const map = new Map();
  if (!user) return map;

  if (user.isPlatformAdmin || user.primaryRole === 'PLATFORM_OWNER' || user.primaryRole === 'ORGANISATION_OWNER') {
    for (const mod of MODULE_MAP.values()) {
      map.set(mod.key, new Set(mod.actions));
    }
    return map;
  }

  const source = Array.isArray(user.modulePermissions)
    ? user.modulePermissions
    : (ROLE_DEFAULT_PERMISSIONS[user.primaryRole] || ROLE_DEFAULT_PERMISSIONS.VIEWER);

  for (const entry of source) {
    if (!entry?.module || !MODULE_MAP.has(entry.module)) continue;
    const supported = new Set(MODULE_MAP.get(entry.module).actions);
    const validActions = (entry.actions || []).filter((a) => supported.has(a));
    if (validActions.length > 0) {
      map.set(entry.module, new Set(validActions));
    }
  }
  return map;
};

// Validate, normalize, and clamp requested permissions to caller's own authority
const sanitizeModulePermissions = (requested, callerUser) => {
  if (!Array.isArray(requested)) return null;
  const callerMap = getEffectivePermissionMap(callerUser);
  const result = [];
  const seen = new Set();

  for (const item of requested) {
    const modKey = String(item?.module || '').trim();
    if (!modKey || seen.has(modKey) || !MODULE_MAP.has(modKey)) continue;

    const allowedForCaller = callerMap.get(modKey);
    if (!allowedForCaller || allowedForCaller.size === 0) continue;

    const supported = new Set(MODULE_MAP.get(modKey).actions);
    const callerHasManage = allowedForCaller.has('manage');
    const cleanActions = Array.from(
      new Set(
        (Array.isArray(item.actions) ? item.actions : [])
          .map((a) => String(a || '').toLowerCase().trim())
          .filter((a) => supported.has(a) && (callerHasManage || allowedForCaller.has(a)))
      )
    );

    if (cleanActions.length > 0) {
      seen.add(modKey);
      result.push({ module: modKey, actions: cleanActions });
    }
  }

  return result;
};

module.exports = {
  PERMISSION_ACTIONS,
  MODULE_GROUPS,
  MODULE_MAP,
  ROLE_DEFAULT_PERMISSIONS,
  getEffectivePermissionMap,
  sanitizeModulePermissions,
};
