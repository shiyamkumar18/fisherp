// Centralized roles, permission groups, and route access for FisherP ERP
export const ROLES = {
  // Standard Platform Roles (5)
  PLATFORM_SUPERADMIN: "platform_superadmin",
  PLATFORM_OPERATIONS: "platform_operations",
  PLATFORM_SUPPORT: "platform_support",
  PLATFORM_FINANCE: "platform_finance",
  PLATFORM_DEVOPS: "platform_devops",
  // Legacy Platform aliases
  PLATFORM_OPERATOR: "platform_operator",
  PLATFORM_BILLING: "platform_billing",
  PLATFORM_SUPPORT_MANAGER: "platform_support_manager",
  PLATFORM_CUSTOMER_SUCCESS: "platform_customer_success",
  PLATFORM_SALES_MANAGER: "platform_sales_manager",
  PLATFORM_ONBOARDING: "platform_onboarding",
  PLATFORM_SUPPORT_L2: "platform_support_l2",
  PLATFORM_SUPPORT_L1: "platform_support_l1",
  // Standard Tenant Roles (8)
  OWNER: "owner",
  ORGANIZATION_ADMIN: "organization_admin",
  FINANCE_MANAGER: "finance_manager",
  ACCOUNTANT: "accountant",
  OPERATIONS_MANAGER: "operations_manager",
  BRANCH_MANAGER: "branch_manager",
  STAFF: "staff",
  VIEWER: "viewer",
  // Legacy Tenant aliases
  TENANT_ADMIN: "tenant_admin",
  PURCHASE_MANAGER: "purchase_manager",
  AUCTION_MANAGER: "auction_manager",
  INVENTORY_MANAGER: "inventory_manager",
  SUPERVISOR: "supervisor",
  SALES_STAFF: "sales_staff",
  TRADER: "trader",
  STORE: "store",
};

const ALL_ROLES = Object.values(ROLES);

const TENANT_ADMIN_ROLES = [ROLES.OWNER, ROLES.ORGANIZATION_ADMIN, ROLES.TENANT_ADMIN];

const MANAGEMENT = [
  ...TENANT_ADMIN_ROLES,
  ROLES.FINANCE_MANAGER,
  ROLES.OPERATIONS_MANAGER,
  ROLES.BRANCH_MANAGER,
  ROLES.SUPERVISOR,
];

const ALL_OPERATIONAL = [
  ...MANAGEMENT,
  ROLES.ACCOUNTANT,
  ROLES.PURCHASE_MANAGER,
  ROLES.INVENTORY_MANAGER,
  ROLES.AUCTION_MANAGER,
  ROLES.TRADER,
  ROLES.SALES_STAFF,
  ROLES.STORE,
  ROLES.STAFF,
  ROLES.VIEWER,
];

export const routeAccess = {
  "/dashboard": ALL_ROLES,
  "/dashboard/orders": ALL_OPERATIONAL,
  "/dashboard/sales": [
    ...MANAGEMENT,
    ROLES.ACCOUNTANT,
    ROLES.TRADER,
    ROLES.SALES_STAFF,
    ROLES.AUCTION_MANAGER,
    ROLES.STAFF,
    ROLES.VIEWER,
  ],
  "/dashboard/purchases": [
    ...MANAGEMENT,
    ROLES.ACCOUNTANT,
    ROLES.PURCHASE_MANAGER,
    ROLES.STORE,
    ROLES.STAFF,
    ROLES.VIEWER,
  ],
  "/dashboard/products": ALL_OPERATIONAL,
  "/dashboard/inventory": ALL_OPERATIONAL,
  "/dashboard/suppliers": [
    ...MANAGEMENT,
    ROLES.ACCOUNTANT,
    ROLES.PURCHASE_MANAGER,
    ROLES.STORE,
    ROLES.STAFF,
    ROLES.VIEWER,
  ],
  "/dashboard/customers": [
    ...MANAGEMENT,
    ROLES.ACCOUNTANT,
    ROLES.TRADER,
    ROLES.SALES_STAFF,
    ROLES.AUCTION_MANAGER,
    ROLES.STAFF,
    ROLES.VIEWER,
  ],
  "/dashboard/payments": [
    ...TENANT_ADMIN_ROLES,
    ROLES.FINANCE_MANAGER,
    ROLES.ACCOUNTANT,
    ROLES.BRANCH_MANAGER,
    ROLES.TRADER,
    ROLES.STORE,
    ROLES.STAFF,
    ROLES.VIEWER,
  ],
  "/dashboard/reports": [
    ...MANAGEMENT,
    ROLES.ACCOUNTANT,
    ROLES.PURCHASE_MANAGER,
    ROLES.INVENTORY_MANAGER,
    ROLES.AUCTION_MANAGER,
    ROLES.TRADER,
    ROLES.VIEWER,
  ],
  "/dashboard/profile": ALL_ROLES,
  "/dashboard/support": ALL_OPERATIONAL,
  "/dashboard/settings": [...TENANT_ADMIN_ROLES],
};

export const canAccessRoute = (role, path, user = null) => {
  const normalizedPath = path.replace(/^\/app/, "") || "/";

  // If authoritative backend module_permissions are available, respect module visibility for narrow staff
  const modPerms = user?.module_permissions;
  const routeModuleMap = {
    "/dashboard/sales": "sales",
    "/dashboard/orders": "sales",
    "/dashboard/purchases": "purchases",
    "/dashboard/inventory": "inventory",
    "/dashboard/products": "products",
    "/dashboard/suppliers": "suppliers",
    "/dashboard/customers": "buyers",
    "/dashboard/payments": "payments",
    "/dashboard/reports": "reports",
    "/dashboard/settings": "settings",
  };
  const mappedModule = routeModuleMap[normalizedPath];
  if (modPerms && mappedModule && modPerms[mappedModule]) {
    if (normalizedPath === "/dashboard/settings") {
      return Boolean(modPerms.settings?.view || modPerms.employees?.view || TENANT_ADMIN_ROLES.includes(role));
    }
    return Boolean(modPerms[mappedModule]?.view);
  }

  const allowedRoles = routeAccess[normalizedPath] ?? ALL_ROLES;
  return allowedRoles.includes(role);
};
