import { useAuthStore } from "@/store/authStore";
import { isPlatformStaffRole } from "@/features/platform/admin/config/platformRbac";

const MODULE_ALIASES = {
  catalog: "products",
  customers: "buyers",
  financials: "finance",
  users: "employees",
  auctions: "auction",
  orders: "sales",
  warehouse: "inventory",
};

const normMod = (mod) => MODULE_ALIASES[mod] || mod;

export const TENANT_ROLE_OPTIONS = [
  { value: "owner", label: "Owner" },
  { value: "organization_admin", label: "Organization Admin" },
  { value: "finance_manager", label: "Finance Manager" },
  { value: "accountant", label: "Accountant" },
  { value: "operations_manager", label: "Operations Manager" },
  { value: "branch_manager", label: "Branch Manager" },
  { value: "staff", label: "Staff" },
  { value: "viewer", label: "Viewer" },
];

export const TENANT_PERMISSION_GROUPS = [
  { key: "purchase_management", label: "Purchase Management" },
  { key: "inventory_management", label: "Inventory Management" },
  { key: "auction_management", label: "Auction Management" },
  { key: "trading_and_sales", label: "Trading & Sales" },
  { key: "store_operations", label: "Store Operations" },
  { key: "supervision", label: "Supervision" },
];

export function usePermission() {
  const { user, impersonation } = useAuthStore();
  const role = impersonation?.role || (impersonation ? "organization_admin" : (user?.role || "guest"));
  const granular = user?.granular_permissions || {};
  const backendMatrix = !impersonation ? user?.module_permissions : null;
  const permissionGroups = Array.isArray(user?.permission_groups) ? user.permission_groups : [];

  const hasPlatformRole = Boolean(user?.is_platform_user || isPlatformStaffRole(user?.role));
  const isRawPlatformStaff = hasPlatformRole && !impersonation;

  const isOwner = () => role === "owner" || Boolean(user?.is_owner);
  const isTenantAdmin = () =>
    role === "owner" || role === "organization_admin" || role === "tenant_admin";
  const isPlatformUser = () => !isRawPlatformStaff && hasPlatformRole;

  const ROLE_HIERARCHY = {
    platform_superadmin: 25,
    platform_super_admin: 25,
    platform_operator: 25,
    platform_devops: 22,
    platform_operations: 21,
    platform_finance: 20,
    platform_support: 18,
    owner: 14,
    organization_admin: 13,
    tenant_admin: 13,
    finance_manager: 11,
    accountant: 10,
    operations_manager: 9,
    branch_manager: 8,
    purchase_manager: 7,
    auction_manager: 7,
    inventory_manager: 7,
    supervisor: 6,
    sales_staff: 4,
    trader: 4,
    store: 3,
    staff: 3,
    viewer: 1,
    guest: 0,
  };
  const roleLevel = ROLE_HIERARCHY[role] || 0;

  const checkPerm = (rawModule, action, defaultCheck) => {
    const mod = normMod(rawModule);
    if (granular && granular[rawModule] && typeof granular[rawModule][action] !== "undefined") {
      return granular[rawModule][action] === true;
    }
    if (granular && granular[mod] && typeof granular[mod][action] !== "undefined") {
      return granular[mod][action] === true;
    }
    if (backendMatrix && backendMatrix[mod] && typeof backendMatrix[mod][action] !== "undefined") {
      return backendMatrix[mod][action] === true;
    }
    return defaultCheck();
  };

  const defaults = {
    dashboard: ["owner", "organization_admin", "tenant_admin", "finance_manager", "accountant", "operations_manager", "branch_manager", "staff", "viewer"],
    sales: ["owner", "organization_admin", "tenant_admin", "operations_manager", "branch_manager", "supervisor", "sales_staff", "trader"],
    purchases: ["owner", "organization_admin", "tenant_admin", "operations_manager", "branch_manager", "supervisor", "purchase_manager", "store"],
    inventory: ["owner", "organization_admin", "tenant_admin", "operations_manager", "branch_manager", "supervisor", "inventory_manager", "store"],
    buyers: ["owner", "organization_admin", "tenant_admin", "operations_manager", "branch_manager", "supervisor", "sales_staff", "trader"],
    suppliers: ["owner", "organization_admin", "tenant_admin", "operations_manager", "branch_manager", "supervisor", "purchase_manager", "store"],
    payments: ["owner", "organization_admin", "tenant_admin", "finance_manager", "accountant", "branch_manager"],
    finance: ["owner", "organization_admin", "tenant_admin", "finance_manager", "accountant"],
    accounting: ["owner", "organization_admin", "tenant_admin", "finance_manager", "accountant"],
    products: ["owner", "organization_admin", "tenant_admin", "operations_manager", "branch_manager", "inventory_manager", "purchase_manager"],
    auction: ["owner", "organization_admin", "tenant_admin", "operations_manager", "auction_manager"],
    branches: ["owner", "organization_admin", "tenant_admin", "branch_manager"],
    reports: ["owner", "organization_admin", "tenant_admin", "finance_manager", "accountant", "operations_manager", "branch_manager"],
    employees: ["owner", "organization_admin", "tenant_admin"],
    settings: ["owner", "organization_admin", "tenant_admin"],
  };

  const groupAllows = (mod, action) => {
    if (role !== "staff") return false;
    const isRead = action === "view";
    if (permissionGroups.includes("purchase_management") && ["purchases", "suppliers", "products", "inventory", "reports"].includes(mod)) {
      return action !== "delete" || mod === "purchases" || mod === "suppliers";
    }
    if (permissionGroups.includes("inventory_management") && ["inventory", "products", "reports"].includes(mod)) {
      return action !== "delete" || mod === "inventory";
    }
    if (permissionGroups.includes("auction_management") && ["auction", "buyers", "reports"].includes(mod)) {
      return action !== "delete" || mod === "auction";
    }
    if (permissionGroups.includes("trading_and_sales") && ["sales", "buyers", "reports"].includes(mod)) {
      return action !== "delete";
    }
    if (permissionGroups.includes("store_operations") && ["purchases", "suppliers", "inventory"].includes(mod)) {
      return action !== "delete";
    }
    if (permissionGroups.includes("supervision") && ["sales", "purchases", "inventory", "buyers", "suppliers"].includes(mod)) {
      return action !== "delete";
    }
    if (permissionGroups.includes("basic_operations") && ["sales", "purchases", "inventory", "buyers"].includes(mod)) {
      return action !== "delete";
    }
    return isRead && ["dashboard", "inventory", "products", "branches"].includes(mod);
  };

  const canEditForm = (module) => {
    if (role === "viewer" || isRawPlatformStaff) return false;
    const mod = normMod(module);
    return checkPerm(
      mod,
      "edit",
      () =>
        (defaults[mod] || []).includes(role) ||
        groupAllows(mod, "edit") ||
        isTenantAdmin() ||
        isPlatformUser()
    );
  };

  const canViewForm = (module) => {
    if (isRawPlatformStaff) return false;
    const mod = normMod(module);
    if (role === "viewer") {
      return !["settings", "employees", "finance", "accounting", "audit_logs"].includes(mod);
    }
    return checkPerm(
      mod,
      "view",
      () =>
        (defaults[mod] || []).includes(role) ||
        groupAllows(mod, "view") ||
        isTenantAdmin() ||
        isPlatformUser()
    );
  };

  const canDelete = (module) => {
    if (isRawPlatformStaff) return false;
    const mod = normMod(module);
    return checkPerm(mod, "delete", () => isTenantAdmin() || isPlatformUser());
  };

  const canViewFinancial = () => {
    if (isRawPlatformStaff) return false;
    return checkPerm("finance", "view", () => defaults.finance.includes(role) || isPlatformUser());
  };

  const canAccessPayments = () => {
    if (isRawPlatformStaff) return false;
    return checkPerm("payments", "view", () => defaults.payments.includes(role) || isPlatformUser());
  };

  const canManageCompanySettings = () => (isRawPlatformStaff ? false : isTenantAdmin() || isPlatformUser());
  const canManageSubscription = () => (isRawPlatformStaff ? false : isTenantAdmin() || isPlatformUser());
  const canManageSecurity = () => (isRawPlatformStaff ? false : isTenantAdmin() || isPlatformUser());
  const canManageStaff = () => {
    if (isRawPlatformStaff) return false;
    return checkPerm("employees", "manage", () => isTenantAdmin() || isPlatformUser());
  };
  const canTransferOwnership = () => !isRawPlatformStaff && isOwner();

  return {
    role,
    roleLevel,
    permissionGroups,
    scopeType: user?.scope_type || "organization",
    assignedBranchIds: user?.assigned_branch_ids || [],
    isRawPlatformStaff,
    isOwner,
    isTenantAdmin,
    isPlatformUser,
    canEditForm,
    canViewForm,
    canViewFinancial,
    canDelete,
    canAccessPayments,
    canManageCompanySettings,
    canManageSubscription,
    canManageSecurity,
    canManageStaff,
    canTransferOwnership,
  };
}
