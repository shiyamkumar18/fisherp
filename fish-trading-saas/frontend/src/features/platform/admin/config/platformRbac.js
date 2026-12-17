export const PLATFORM_CAPABILITIES = {
  COMMAND_OVERVIEW: "command_overview",
  TENANT_READ: "tenant_read",
  TENANT_WRITE: "tenant_write",
  BILLING_READ: "billing_read",
  BILLING_WRITE: "billing_write",
  FINANCE_READ: "finance_read",
  SUPPORT_READ: "support_read",
  SUPPORT_WRITE: "support_write",
  SUPPORT_MANAGE: "support_manage",
  DEVOPS_READ: "devops_read",
  DEVOPS_OPS: "devops_ops",
  GROWTH_READ: "growth_read",
  ONBOARDING_READ: "onboarding_read",
  ONBOARDING_WRITE: "onboarding_write",
  CUSTOMER_SUCCESS_READ: "customer_success_read",
  CUSTOMER_SUCCESS_WRITE: "customer_success_write",
  NOTIFICATIONS_READ: "notifications_read",
  NOTIFICATIONS_SEND: "notifications_send",
  AUDIT_READ: "audit_read",
  SECURITY_AUDIT_READ: "security_audit_read",
  SECURITY_ADMIN: "security_admin",
  STAFF_MANAGE: "staff_manage",
  IMPERSONATE: "impersonate",
};

const ALL_CAPS = Object.values(PLATFORM_CAPABILITIES);
const C = PLATFORM_CAPABILITIES;

export const PLATFORM_PERMISSION_GROUP_CAPS = {
  billing: [
    C.TENANT_READ,
    C.BILLING_READ,
    C.BILLING_WRITE,
    C.SUPPORT_READ,
    C.SUPPORT_WRITE,
    C.NOTIFICATIONS_READ,
    C.NOTIFICATIONS_SEND,
  ],
  finance_reporting: [C.BILLING_READ, C.FINANCE_READ],
  support_l1: [C.TENANT_READ, C.SUPPORT_READ, C.SUPPORT_WRITE],
  support_l2: [C.TENANT_READ, C.SUPPORT_READ, C.SUPPORT_WRITE, C.DEVOPS_READ, C.AUDIT_READ, C.IMPERSONATE],
  support_l2_legacy: [
    C.TENANT_READ,
    C.BILLING_READ,
    C.SUPPORT_READ,
    C.SUPPORT_WRITE,
    C.AUDIT_READ,
    C.NOTIFICATIONS_READ,
    C.IMPERSONATE,
  ],
  support_management: [
    C.TENANT_READ,
    C.SUPPORT_READ,
    C.SUPPORT_WRITE,
    C.SUPPORT_MANAGE,
    C.AUDIT_READ,
    C.NOTIFICATIONS_READ,
    C.NOTIFICATIONS_SEND,
    C.IMPERSONATE,
  ],
  customer_success: [
    C.TENANT_READ,
    C.CUSTOMER_SUCCESS_READ,
    C.CUSTOMER_SUCCESS_WRITE,
    C.ONBOARDING_READ,
    C.SUPPORT_READ,
    C.SUPPORT_WRITE,
    C.NOTIFICATIONS_READ,
    C.NOTIFICATIONS_SEND,
  ],
  sales: [C.TENANT_READ, C.BILLING_READ, C.GROWTH_READ],
  onboarding: [
    C.TENANT_READ,
    C.ONBOARDING_READ,
    C.ONBOARDING_WRITE,
    C.SUPPORT_READ,
    C.SUPPORT_WRITE,
    C.NOTIFICATIONS_READ,
    C.NOTIFICATIONS_SEND,
  ],
  devops_ops: [C.DEVOPS_READ, C.DEVOPS_OPS, C.NOTIFICATIONS_READ],
};

export const PLATFORM_GROUP_OPTIONS = [
  { key: "billing", label: "Billing" },
  { key: "finance_reporting", label: "Finance Analytics" },
  { key: "support_l1", label: "Support L1" },
  { key: "support_l2", label: "Support L2" },
  { key: "support_management", label: "Support Management" },
  { key: "customer_success", label: "Customer Success" },
  { key: "sales", label: "Sales & Pipeline" },
  { key: "onboarding", label: "Onboarding" },
  { key: "devops_ops", label: "DevOps & Infrastructure" },
];

export const PLATFORM_BASE_ROLE_CAPABILITIES = {
  platform_superadmin: ALL_CAPS,
  platform_operations: [C.COMMAND_OVERVIEW, C.TENANT_READ],
  platform_support: [C.COMMAND_OVERVIEW, C.TENANT_READ, C.SUPPORT_READ, C.SUPPORT_WRITE],
  platform_finance: [C.COMMAND_OVERVIEW, C.BILLING_READ],
  platform_devops: [C.COMMAND_OVERVIEW, C.DEVOPS_READ, C.DEVOPS_OPS, C.NOTIFICATIONS_READ],
};

// Complete compatibility lookup for both canonical 5 roles and legacy role strings
export const PLATFORM_ROLE_CAPABILITIES = {
  platform_superadmin: ALL_CAPS,
  platform_operator: ALL_CAPS,
  platform_super_admin: ALL_CAPS,
  platform_maintainer: ALL_CAPS,
  platform_operations: [
    C.COMMAND_OVERVIEW,
    C.TENANT_READ,
    C.CUSTOMER_SUCCESS_READ,
    C.ONBOARDING_READ,
  ],
  platform_support: [
    C.COMMAND_OVERVIEW,
    C.TENANT_READ,
    C.BILLING_READ,
    C.SUPPORT_READ,
    C.SUPPORT_WRITE,
    C.AUDIT_READ,
    C.NOTIFICATIONS_READ,
    C.IMPERSONATE,
  ],
  platform_devops: [
    C.COMMAND_OVERVIEW,
    C.DEVOPS_READ,
    C.DEVOPS_OPS,
    C.NOTIFICATIONS_READ,
  ],
  platform_finance: [
    C.COMMAND_OVERVIEW,
    C.BILLING_READ,
    C.FINANCE_READ,
  ],
  platform_billing: [
    C.COMMAND_OVERVIEW,
    ...PLATFORM_PERMISSION_GROUP_CAPS.billing,
  ],
  platform_support_manager: [
    C.COMMAND_OVERVIEW,
    ...PLATFORM_PERMISSION_GROUP_CAPS.support_management,
  ],
  platform_customer_success: [
    C.COMMAND_OVERVIEW,
    ...PLATFORM_PERMISSION_GROUP_CAPS.customer_success,
  ],
  platform_sales_manager: [
    C.COMMAND_OVERVIEW,
    ...PLATFORM_PERMISSION_GROUP_CAPS.sales,
  ],
  platform_onboarding: [
    C.COMMAND_OVERVIEW,
    ...PLATFORM_PERMISSION_GROUP_CAPS.onboarding,
  ],
  platform_support_l2: [
    C.COMMAND_OVERVIEW,
    ...PLATFORM_PERMISSION_GROUP_CAPS.support_l2,
  ],
  platform_support_l1: [
    C.COMMAND_OVERVIEW,
    ...PLATFORM_PERMISSION_GROUP_CAPS.support_l1,
  ],
};

export const PLATFORM_STAFF_ROLES = new Set(Object.keys(PLATFORM_ROLE_CAPABILITIES));

export const PLATFORM_ROLE_META = {
  platform_superadmin: {
    label: "Platform Superadmin",
    dashboardTitle: "Platform Command Center",
    dashboardSubtitle:
      "Monitor platform health, tenant activity, revenue and operational performance across FisherP.",
    focus: "operator",
  },
  platform_operator: {
    label: "Platform Superadmin",
    dashboardTitle: "Platform Command Center",
    dashboardSubtitle:
      "Monitor platform health, tenant activity, revenue and operational performance across FisherP.",
    focus: "operator",
  },
  platform_operations: {
    label: "Platform Operations",
    dashboardTitle: "Platform Operations & Customer Lifecycle",
    dashboardSubtitle:
      "Coordinate tenant onboarding, customer health, growth funnel, and support management.",
    focus: "customer_success",
  },
  platform_support: {
    label: "Platform Support",
    dashboardTitle: "Support Command Workspace",
    dashboardSubtitle:
      "Track live tenant tickets, SLA compliance, and authorized troubleshooting workflows.",
    focus: "support",
  },
  platform_devops: {
    label: "Platform DevOps",
    dashboardTitle: "Infrastructure & Reliability Operations",
    dashboardSubtitle:
      "Live database, Redis, API gateway, worker queues, and system incident diagnostics.",
    focus: "devops",
  },
  platform_finance: {
    label: "Platform Finance",
    dashboardTitle: "Finance & Revenue Reconciliation",
    dashboardSubtitle:
      "Monthly recurring revenue, ARR, tier performance, collections ledger, and billing governance.",
    focus: "finance",
  },
  platform_billing: {
    label: "Platform Billing",
    dashboardTitle: "Subscription Billing & Dunning Desk",
    dashboardSubtitle:
      "Manage failed renewals, subscription lifecycles, billing exceptions, and billing tickets.",
    focus: "billing",
  },
  platform_support_manager: {
    label: "Support Manager",
    dashboardTitle: "Support Operations & SLA Oversight",
    dashboardSubtitle:
      "Supervise team workload, agent ticket allocations, escalations, and SLA adherence.",
    focus: "support_manager",
  },
  platform_customer_success: {
    label: "Customer Success",
    dashboardTitle: "Customer Health & Retention Workspace",
    dashboardSubtitle:
      "Monitor tenant engagement, onboarding adoption, churn risk signals, and renewal outreach.",
    focus: "customer_success",
  },
  platform_sales_manager: {
    label: "Sales Manager",
    dashboardTitle: "Acquisition Funnel & Plan Pipeline",
    dashboardSubtitle:
      "Track new workspace registrations, conversion stages, plan distribution, and pipeline momentum.",
    focus: "sales_manager",
  },
  platform_onboarding: {
    label: "Onboarding Specialist",
    dashboardTitle: "Tenant Onboarding Command",
    dashboardSubtitle:
      "Guide newly registered workspaces through setup checklists, activation stages, and support handover.",
    focus: "onboarding",
  },
  platform_support_l2: {
    label: "Support L2",
    dashboardTitle: "Technical Escalations Desk (L2)",
    dashboardSubtitle:
      "Investigate escalated technical cases, system diagnostics, and authorized tenant sessions.",
    focus: "support_l2",
  },
  platform_support_l1: {
    label: "Support L1",
    dashboardTitle: "First-Line Support Desk (L1)",
    dashboardSubtitle:
      "Triage incoming tenant tickets, assist first-line troubleshooting, and escalate complex issues to L2.",
    focus: "support_l1",
  },
};

export const LEGACY_PLATFORM_ALIAS_MAP = {
  platform_operator: "platform_superadmin",
  platform_super_admin: "platform_superadmin",
  platform_maintainer: "platform_superadmin",
  platform_support_manager: "platform_operations",
  platform_customer_success: "platform_operations",
  platform_sales_manager: "platform_operations",
  platform_onboarding: "platform_operations",
  platform_billing: "platform_finance",
  platform_support_l2: "platform_support",
  platform_support_l1: "platform_support",
};

export function isPlatformStaffRole(role) {
  return Boolean(role && PLATFORM_STAFF_ROLES.has(role));
}

export function normalizePlatformRole(role) {
  return LEGACY_PLATFORM_ALIAS_MAP[role] || role;
}

export function getUserCapabilities(user) {
  if (!user) return new Set();
  if (Array.isArray(user.platform_capabilities) && user.platform_capabilities.length > 0) {
    return new Set(user.platform_capabilities);
  }
  const canonicalRole = normalizePlatformRole(user.role);
  const groups = Array.isArray(user.permission_groups) ? user.permission_groups : [];
  if (groups.length > 0 && PLATFORM_BASE_ROLE_CAPABILITIES[canonicalRole]) {
    const caps = new Set(PLATFORM_BASE_ROLE_CAPABILITIES[canonicalRole]);
    if (canonicalRole === "platform_superadmin") return new Set(ALL_CAPS);
    groups.forEach((g) => {
      (PLATFORM_PERMISSION_GROUP_CAPS[g] || []).forEach((c) => caps.add(c));
    });
    return caps;
  }
  return new Set(PLATFORM_ROLE_CAPABILITIES[user.role] || PLATFORM_ROLE_CAPABILITIES[canonicalRole] || []);
}

export function hasPlatformCapability(user, required) {
  if (!user) return false;
  if (!required) return isPlatformStaffRole(user.role) || Boolean(user.is_platform_user);
  const caps = getUserCapabilities(user);
  if (Array.isArray(required)) {
    return required.some((cap) => caps.has(cap));
  }
  return caps.has(required);
}

export function getPlatformRoleMeta(role) {
  if (!role) return PLATFORM_ROLE_META.platform_superadmin;
  if (PLATFORM_ROLE_META[role]) return PLATFORM_ROLE_META[role];
  const normalized = normalizePlatformRole(role);
  return PLATFORM_ROLE_META[normalized] || PLATFORM_ROLE_META.platform_superadmin;
}
