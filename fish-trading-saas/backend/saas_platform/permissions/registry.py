"""Centralized FisherP Three-Layer RBAC Registry.

Authoritative source of truth for:
- Layer A: Standard Platform Roles (5) and Standard Tenant Roles (8)
- Layer B: Modules, Actions, Permission Groups, and Default Role-Permission Matrices
- Layer C: Scope boundaries (platform, organization, branch)
- Lossless Legacy Role Mapping & Privilege-Escalation Guards
"""

from __future__ import annotations

from copy import deepcopy


# =============================================================================
# Actions & Modules (Centralized Permission Registry)
# =============================================================================

CANONICAL_ACTIONS = (
    "view",
    "create",
    "edit",
    "delete",
    "approve",
    "export",
    "manage",
)

ACTION_ALIASES = {
    "print": "export",
    "financial_access": "view",
    "settings_access": "manage",
    "admin_override": "manage",
    "manage_staff": "manage",
}

CANONICAL_MODULES = (
    "dashboard",
    "sales",
    "purchases",
    "inventory",
    "auction",
    "products",
    "buyers",
    "suppliers",
    "finance",
    "payments",
    "accounting",
    "branches",
    "employees",
    "reports",
    "settings",
    "platform_administration",
)

MODULE_META = {
    "dashboard": {"label": "Dashboard", "scope": "tenant", "actions": ("view", "export")},
    "sales": {"label": "Sales & Invoicing", "scope": "tenant", "actions": ("view", "create", "edit", "delete", "approve", "export")},
    "purchases": {"label": "Purchases & Procurement", "scope": "tenant", "actions": ("view", "create", "edit", "delete", "approve", "export")},
    "inventory": {"label": "Inventory & Cold Storage", "scope": "tenant", "actions": ("view", "create", "edit", "delete", "approve", "export")},
    "auction": {"label": "Auction Management", "scope": "tenant", "actions": ("view", "create", "edit", "delete", "approve", "export")},
    "products": {"label": "Products & Categories", "scope": "tenant", "actions": ("view", "create", "edit", "delete", "export")},
    "buyers": {"label": "Buyers & Customers", "scope": "tenant", "actions": ("view", "create", "edit", "delete", "export")},
    "suppliers": {"label": "Suppliers & Fishermen", "scope": "tenant", "actions": ("view", "create", "edit", "delete", "export")},
    "finance": {"label": "Finance & Profit Analytics", "scope": "tenant", "actions": ("view", "create", "edit", "delete", "approve", "export", "manage")},
    "payments": {"label": "Payments & Settlements", "scope": "tenant", "actions": ("view", "create", "edit", "delete", "approve", "export")},
    "accounting": {"label": "Accounting & Ledger", "scope": "tenant", "actions": ("view", "create", "edit", "delete", "approve", "export", "manage")},
    "branches": {"label": "Branches & Depots", "scope": "tenant", "actions": ("view", "create", "edit", "delete", "manage")},
    "employees": {"label": "Employees & Team Access", "scope": "tenant", "actions": ("view", "create", "edit", "delete", "manage")},
    "reports": {"label": "Reports & Analytics", "scope": "tenant", "actions": ("view", "export")},
    "settings": {"label": "Settings & Policies", "scope": "tenant", "actions": ("view", "edit", "manage")},
    "platform_administration": {"label": "Platform Administration", "scope": "platform", "actions": ("view", "create", "edit", "delete", "approve", "export", "manage")},
}

# Support both canonical module names and existing codebase aliases seamlessly.
MODULE_ALIASES = {
    "catalog": "products",
    "customers": "buyers",
    "financials": "finance",
    "users": "employees",
    "auctions": "auction",
    "fish_trading": "auction",
    "orders": "sales",
    "warehouse": "inventory",
    "audit_logs": "reports",
    "crm": "buyers",
}

TENANT_MODULE_KEYS = tuple(m for m in CANONICAL_MODULES if m != "platform_administration")


def normalize_module(module: str) -> str:
    mod = (module or "").strip().lower()
    return MODULE_ALIASES.get(mod, mod)


def normalize_action(action: str) -> str:
    act = (action or "").strip().lower()
    return ACTION_ALIASES.get(act, act)


# =============================================================================
# Platform Capabilities & 5 Standard Platform Roles
# =============================================================================

CAP_COMMAND_OVERVIEW = "command_overview"
CAP_TENANT_READ = "tenant_read"
CAP_TENANT_WRITE = "tenant_write"
CAP_BILLING_READ = "billing_read"
CAP_BILLING_WRITE = "billing_write"
CAP_FINANCE_READ = "finance_read"
CAP_SUPPORT_READ = "support_read"
CAP_SUPPORT_WRITE = "support_write"
CAP_SUPPORT_MANAGE = "support_manage"
CAP_DEVOPS_READ = "devops_read"
CAP_DEVOPS_OPS = "devops_ops"
CAP_GROWTH_READ = "growth_read"
CAP_ONBOARDING_READ = "onboarding_read"
CAP_ONBOARDING_WRITE = "onboarding_write"
CAP_CUSTOMER_SUCCESS_READ = "customer_success_read"
CAP_CUSTOMER_SUCCESS_WRITE = "customer_success_write"
CAP_NOTIFICATIONS_READ = "notifications_read"
CAP_NOTIFICATIONS_SEND = "notifications_send"
CAP_AUDIT_READ = "audit_read"
CAP_SECURITY_AUDIT_READ = "security_audit_read"
CAP_SECURITY_ADMIN = "security_admin"
CAP_STAFF_MANAGE = "staff_manage"
CAP_IMPERSONATE = "impersonate"

ALL_PLATFORM_CAPABILITIES = frozenset({
    CAP_COMMAND_OVERVIEW,
    CAP_TENANT_READ,
    CAP_TENANT_WRITE,
    CAP_BILLING_READ,
    CAP_BILLING_WRITE,
    CAP_FINANCE_READ,
    CAP_SUPPORT_READ,
    CAP_SUPPORT_WRITE,
    CAP_SUPPORT_MANAGE,
    CAP_DEVOPS_READ,
    CAP_DEVOPS_OPS,
    CAP_GROWTH_READ,
    CAP_ONBOARDING_READ,
    CAP_ONBOARDING_WRITE,
    CAP_CUSTOMER_SUCCESS_READ,
    CAP_CUSTOMER_SUCCESS_WRITE,
    CAP_NOTIFICATIONS_READ,
    CAP_NOTIFICATIONS_SEND,
    CAP_AUDIT_READ,
    CAP_SECURITY_AUDIT_READ,
    CAP_SECURITY_ADMIN,
    CAP_STAFF_MANAGE,
    CAP_IMPERSONATE,
})

STANDARD_PLATFORM_ROLES = {
    "platform_superadmin": {
        "label": "Platform Superadmin",
        "description": "Unrestricted SaaS platform administration, governance, security, and emergency controls.",
        "level": 25,
        "base_capabilities": ALL_PLATFORM_CAPABILITIES,
        "default_groups": (
            "billing",
            "finance_reporting",
            "support_l1",
            "support_l2",
            "support_management",
            "customer_success",
            "sales",
            "onboarding",
            "devops_ops",
        ),
    },
    "platform_operations": {
        "label": "Platform Operations",
        "description": "Cross-tenant customer operations, onboarding, growth pipeline, and support leadership via permission groups.",
        "level": 21,
        "base_capabilities": frozenset({CAP_COMMAND_OVERVIEW, CAP_TENANT_READ}),
        "default_groups": (),
    },
    "platform_support": {
        "label": "Platform Support",
        "description": "Customer troubleshooting, ticket triage, and tiered escalation via support permission groups.",
        "level": 18,
        "base_capabilities": frozenset({CAP_COMMAND_OVERVIEW, CAP_TENANT_READ, CAP_SUPPORT_READ, CAP_SUPPORT_WRITE}),
        "default_groups": ("support_l1",),
    },
    "platform_finance": {
        "label": "Platform Finance",
        "description": "SaaS revenue analytics, reconciliation, subscription billing, and dunning via finance/billing groups.",
        "level": 20,
        "base_capabilities": frozenset({CAP_COMMAND_OVERVIEW, CAP_BILLING_READ}),
        "default_groups": (),
    },
    "platform_devops": {
        "label": "Platform DevOps",
        "description": "Platform reliability, infrastructure health, Celery workers, diagnostics, and technical alerts.",
        "level": 22,
        "base_capabilities": frozenset({CAP_COMMAND_OVERVIEW, CAP_DEVOPS_READ, CAP_DEVOPS_OPS, CAP_NOTIFICATIONS_READ}),
        "default_groups": ("devops_ops",),
    },
}

PLATFORM_PERMISSION_GROUPS = {
    "billing": {
        "label": "Billing",
        "description": "Subscription billing administration, failed payment recovery, and billing tickets.",
        "capabilities": frozenset({
            CAP_TENANT_READ,
            CAP_BILLING_READ,
            CAP_BILLING_WRITE,
            CAP_SUPPORT_READ,
            CAP_SUPPORT_WRITE,
            CAP_NOTIFICATIONS_READ,
            CAP_NOTIFICATIONS_SEND,
        }),
    },
    "finance_reporting": {
        "label": "Finance Analytics",
        "description": "Read-only revenue analytics, MRR/ARR ledger, and billing history reports.",
        "capabilities": frozenset({CAP_BILLING_READ, CAP_FINANCE_READ}),
    },
    "support_l1": {
        "label": "Support L1",
        "description": "First-line ticket triage, tenant read lookup, and initial troubleshooting.",
        "capabilities": frozenset({CAP_TENANT_READ, CAP_SUPPORT_READ, CAP_SUPPORT_WRITE}),
    },
    "support_l2": {
        "label": "Support L2",
        "description": "Technical escalation handling, diagnostic reads, audit trail review, and audited impersonation.",
        "capabilities": frozenset({
            CAP_TENANT_READ,
            CAP_SUPPORT_READ,
            CAP_SUPPORT_WRITE,
            CAP_DEVOPS_READ,
            CAP_AUDIT_READ,
            CAP_IMPERSONATE,
        }),
    },
    "support_l2_legacy": {
        "label": "Support (Billing Read & Impersonation)",
        "description": "Preserved capability bundle for legacy platform_support accounts (read billing, audit, impersonate).",
        "capabilities": frozenset({
            CAP_TENANT_READ,
            CAP_BILLING_READ,
            CAP_SUPPORT_READ,
            CAP_SUPPORT_WRITE,
            CAP_AUDIT_READ,
            CAP_NOTIFICATIONS_READ,
            CAP_IMPERSONATE,
        }),
    },
    "support_management": {
        "label": "Support Management",
        "description": "Support team allocation, SLA oversight, escalations, notifications, and audited impersonation.",
        "capabilities": frozenset({
            CAP_TENANT_READ,
            CAP_SUPPORT_READ,
            CAP_SUPPORT_WRITE,
            CAP_SUPPORT_MANAGE,
            CAP_AUDIT_READ,
            CAP_NOTIFICATIONS_READ,
            CAP_NOTIFICATIONS_SEND,
            CAP_IMPERSONATE,
        }),
    },
    "customer_success": {
        "label": "Customer Success",
        "description": "Tenant health monitoring, churn prevention, renewal follow-ups, and CS tickets.",
        "capabilities": frozenset({
            CAP_TENANT_READ,
            CAP_CUSTOMER_SUCCESS_READ,
            CAP_CUSTOMER_SUCCESS_WRITE,
            CAP_ONBOARDING_READ,
            CAP_SUPPORT_READ,
            CAP_SUPPORT_WRITE,
            CAP_NOTIFICATIONS_READ,
            CAP_NOTIFICATIONS_SEND,
        }),
    },
    "sales": {
        "label": "Sales",
        "description": "SaaS growth funnel, lead pipeline, plan distribution, and revenue metrics.",
        "capabilities": frozenset({CAP_TENANT_READ, CAP_BILLING_READ, CAP_GROWTH_READ}),
    },
    "onboarding": {
        "label": "Onboarding",
        "description": "New workspace onboarding checklists, activation assistance, and customer handover.",
        "capabilities": frozenset({
            CAP_TENANT_READ,
            CAP_ONBOARDING_READ,
            CAP_ONBOARDING_WRITE,
            CAP_SUPPORT_READ,
            CAP_SUPPORT_WRITE,
            CAP_NOTIFICATIONS_READ,
            CAP_NOTIFICATIONS_SEND,
        }),
    },
    "devops_ops": {
        "label": "DevOps & Infrastructure",
        "description": "Live infrastructure health, worker monitoring, service diagnostics, and technical alerts.",
        "capabilities": frozenset({CAP_DEVOPS_READ, CAP_DEVOPS_OPS, CAP_NOTIFICATIONS_READ}),
    },
}

# Lossless mapping from old 11+ platform roles -> (canonical_role, permission_groups)
LEGACY_PLATFORM_ROLE_MAP = {
    "platform_superadmin": ("platform_superadmin", ()),
    "platform_operator": ("platform_superadmin", ()),
    "platform_super_admin": ("platform_superadmin", ()),
    "platform_maintainer": ("platform_superadmin", ()),
    "platform_operations": ("platform_operations", ("customer_success", "onboarding")),
    "platform_support_manager": ("platform_operations", ("support_management",)),
    "platform_customer_success": ("platform_operations", ("customer_success",)),
    "platform_sales_manager": ("platform_operations", ("sales",)),
    "platform_onboarding": ("platform_operations", ("onboarding",)),
    "platform_support": ("platform_support", ("support_l2_legacy",)),
    "platform_support_l2": ("platform_support", ("support_l2",)),
    "platform_support_l1": ("platform_support", ("support_l1",)),
    "platform_finance": ("platform_finance", ("finance_reporting",)),
    "platform_billing": ("platform_finance", ("billing",)),
    "platform_devops": ("platform_devops", ("devops_ops",)),
}


# =============================================================================
# 8 Standard Tenant Roles & 6+ Tenant Permission Groups
# =============================================================================

def _matrix_from_spec(spec: dict[str, tuple[str, ...] | list[str]]) -> dict[str, dict[str, bool]]:
    """Build a complete module -> action -> bool dictionary strictly default-deny."""
    matrix = {
        module: {action: False for action in CANONICAL_ACTIONS}
        for module in TENANT_MODULE_KEYS
    }
    for raw_mod, actions in (spec or {}).items():
        mod = normalize_module(raw_mod)
        if mod not in matrix:
            continue
        for raw_act in actions:
            act = normalize_action(raw_act)
            if act in matrix[mod]:
                matrix[mod][act] = True
    return matrix


_OWNER_ALL_TENANT = {
    mod: list(MODULE_META[mod]["actions"])
    for mod in TENANT_MODULE_KEYS
}

_ORG_ADMIN_TENANT = deepcopy(_OWNER_ALL_TENANT)

STANDARD_TENANT_ROLES = {
    "owner": {
        "label": "Owner",
        "description": "Primary organization owner with full workspace authority, security governance, and ownership transfer rights.",
        "level": 14,
        "default_scope": "organization",
        "matrix": _matrix_from_spec(_OWNER_ALL_TENANT),
    },
    "organization_admin": {
        "label": "Organization Admin",
        "description": "Senior organization administrator with full module and user management, excluding owner removal or ownership transfer.",
        "level": 13,
        "default_scope": "organization",
        "matrix": _matrix_from_spec(_ORG_ADMIN_TENANT),
    },
    "finance_manager": {
        "label": "Finance Manager",
        "description": "Full financial governance across finance, payments, accounting, approvals, and financial reports.",
        "level": 11,
        "default_scope": "organization",
        "matrix": _matrix_from_spec({
            "dashboard": ("view", "export"),
            "finance": ("view", "create", "edit", "delete", "approve", "export", "manage"),
            "payments": ("view", "create", "edit", "delete", "approve", "export"),
            "accounting": ("view", "create", "edit", "delete", "approve", "export", "manage"),
            "reports": ("view", "export"),
            "sales": ("view", "export"),
            "purchases": ("view", "export"),
            "inventory": ("view",),
            "auction": ("view",),
            "products": ("view",),
            "buyers": ("view",),
            "suppliers": ("view",),
            "branches": ("view",),
        }),
    },
    "accountant": {
        "label": "Accountant",
        "description": "Daily accounting, payments, and financial reporting without destructive delete or policy admin.",
        "level": 10,
        "default_scope": "organization",
        "matrix": _matrix_from_spec({
            "dashboard": ("view",),
            "accounting": ("view", "create", "edit", "export"),
            "payments": ("view", "create", "edit", "export"),
            "finance": ("view", "create", "edit", "export"),
            "reports": ("view", "export"),
            "sales": ("view",),
            "purchases": ("view",),
            "inventory": ("view",),
            "auction": ("view",),
            "products": ("view",),
            "buyers": ("view",),
            "suppliers": ("view",),
            "branches": ("view",),
        }),
    },
    "operations_manager": {
        "label": "Operations Manager",
        "description": "End-to-end trading, procurement, inventory, and auction operations scoped to organization or assigned branches.",
        "level": 9,
        "default_scope": "branch",
        "matrix": _matrix_from_spec({
            "dashboard": ("view",),
            "sales": ("view", "create", "edit", "approve", "export"),
            "purchases": ("view", "create", "edit", "approve", "export"),
            "inventory": ("view", "create", "edit", "approve", "export"),
            "auction": ("view", "create", "edit", "approve"),
            "products": ("view", "create", "edit"),
            "buyers": ("view", "create", "edit"),
            "suppliers": ("view", "create", "edit"),
            "branches": ("view",),
            "reports": ("view", "export"),
        }),
    },
    "branch_manager": {
        "label": "Branch Manager",
        "description": "Manages trading, procurement, stock, and daily branch workflows strictly within assigned branches.",
        "level": 8,
        "default_scope": "branch",
        "matrix": _matrix_from_spec({
            "dashboard": ("view",),
            "sales": ("view", "create", "edit", "delete", "approve", "export"),
            "purchases": ("view", "create", "edit", "delete", "approve", "export"),
            "inventory": ("view", "create", "edit", "delete", "approve", "export"),
            "auction": ("view", "create", "edit"),
            "products": ("view", "create", "edit"),
            "buyers": ("view", "create", "edit"),
            "suppliers": ("view", "create", "edit"),
            "payments": ("view",),
            "branches": ("view",),
            "reports": ("view", "export"),
        }),
    },
    "staff": {
        "label": "Staff",
        "description": "Baseline operational staff whose exact capabilities come from assigned permission groups or custom roles.",
        "level": 3,
        "default_scope": "organization",
        "matrix": _matrix_from_spec({
            "dashboard": ("view",),
            "inventory": ("view",),
            "products": ("view",),
            "branches": ("view",),
        }),
    },
    "viewer": {
        "label": "Viewer",
        "description": "Strict read-only observer across operational modules without settings, user management, or financial mutation.",
        "level": 1,
        "default_scope": "organization",
        "matrix": _matrix_from_spec({
            "dashboard": ("view",),
            "sales": ("view",),
            "purchases": ("view",),
            "inventory": ("view",),
            "auction": ("view",),
            "products": ("view",),
            "buyers": ("view",),
            "suppliers": ("view",),
            "payments": ("view",),
            "branches": ("view",),
            "reports": ("view",),
        }),
    },
}

TENANT_PERMISSION_GROUPS = {
    "purchase_management": {
        "label": "Purchase Management",
        "description": "Procurement batch intake, supplier management, catalog pricing, and stock receiving.",
        "matrix": _matrix_from_spec({
            "dashboard": ("view",),
            "purchases": ("view", "create", "edit", "delete", "export"),
            "suppliers": ("view", "create", "edit", "delete"),
            "products": ("view", "create", "edit"),
            "inventory": ("view", "edit"),
            "sales": ("view",),
            "payments": ("view",),
            "reports": ("view", "export"),
        }),
    },
    "inventory_management": {
        "label": "Inventory Management",
        "description": "Cold-storage stock tracking, wastage/adjustments, telemetry, and product catalog upkeep.",
        "matrix": _matrix_from_spec({
            "dashboard": ("view",),
            "inventory": ("view", "create", "edit", "delete", "export"),
            "products": ("view", "create", "edit"),
            "purchases": ("view",),
            "reports": ("view", "export"),
        }),
    },
    "auction_management": {
        "label": "Auction Management",
        "description": "Harbor auction lots, live seafood trading bids, buyer onboarding, and auction reporting.",
        "matrix": _matrix_from_spec({
            "dashboard": ("view",),
            "auction": ("view", "create", "edit", "delete", "approve", "export"),
            "sales": ("view",),
            "purchases": ("view",),
            "inventory": ("view",),
            "buyers": ("view", "create", "edit"),
            "reports": ("view", "export"),
        }),
    },
    "trading_and_sales": {
        "label": "Trading & Sales",
        "description": "Customer invoicing, buyer management, buyer collections visibility, and stock availability checks.",
        "matrix": _matrix_from_spec({
            "dashboard": ("view",),
            "sales": ("view", "create", "edit", "export"),
            "buyers": ("view", "create", "edit"),
            "inventory": ("view",),
            "products": ("view",),
            "payments": ("view",),
            "reports": ("view", "export"),
        }),
    },
    "store_operations": {
        "label": "Store Operations",
        "description": "Warehouse intake, supplier deliveries, stock adjustments, and supplier payment tracking.",
        "matrix": _matrix_from_spec({
            "dashboard": ("view",),
            "purchases": ("view", "create", "edit"),
            "suppliers": ("view", "create", "edit"),
            "inventory": ("view", "create", "edit"),
            "payments": ("view",),
            "products": ("view",),
        }),
    },
    "supervision": {
        "label": "Supervision",
        "description": "Operational floor supervision across daily sales, procurement, inventory, and counterparties.",
        "matrix": _matrix_from_spec({
            "dashboard": ("view",),
            "sales": ("view", "create", "edit"),
            "purchases": ("view", "create", "edit"),
            "inventory": ("view", "create", "edit"),
            "buyers": ("view", "create", "edit"),
            "suppliers": ("view", "create", "edit"),
            "reports": ("view",),
        }),
    },
    "basic_operations": {
        "label": "Basic Operations",
        "description": "Day-to-day floor support for assigned sales, purchase, inventory, and buyer entries.",
        "matrix": _matrix_from_spec({
            "dashboard": ("view",),
            "sales": ("view", "create", "edit"),
            "purchases": ("view", "create", "edit"),
            "inventory": ("view", "create", "edit"),
            "buyers": ("view", "create", "edit"),
            "suppliers": ("view",),
            "products": ("view",),
            "reports": ("view",),
        }),
    },
}

LEGACY_TENANT_ROLE_MAP = {
    "owner": ("owner", ()),
    "organization_admin": ("organization_admin", ()),
    "tenant_admin": ("organization_admin", ()),  # owner resolved by company.admin_id check
    "finance_manager": ("finance_manager", ()),
    "accountant": ("accountant", ()),
    "operations_manager": ("operations_manager", ()),
    "branch_manager": ("branch_manager", ()),
    "purchase_manager": ("staff", ("purchase_management",)),
    "inventory_manager": ("staff", ("inventory_management",)),
    "auction_manager": ("staff", ("auction_management",)),
    "supervisor": ("staff", ("supervision",)),
    "trader": ("staff", ("trading_and_sales",)),
    "sales_staff": ("staff", ("trading_and_sales",)),
    "store": ("staff", ("store_operations",)),
    "store_accounts": ("staff", ("store_operations",)),
    "staff": ("staff", ("basic_operations",)),
    "viewer": ("viewer", ()),
}

PLATFORM_ROLE_KEYS = frozenset(STANDARD_PLATFORM_ROLES.keys())
TENANT_ROLE_KEYS = frozenset(STANDARD_TENANT_ROLES.keys())


# =============================================================================
# Resolution & Evaluation Helpers
# =============================================================================

def resolve_platform_role_and_groups(user) -> tuple[str | None, tuple[str, ...]]:
    """Return canonical platform role + effective platform permission groups."""
    if not user or not getattr(user, "is_authenticated", False):
        return None, ()
    if not getattr(user, "is_active", False) or getattr(user, "is_suspended", False):
        return None, ()

    raw_role = getattr(user, "role", None)
    raw_groups = tuple(g for g in (getattr(user, "permission_groups", None) or []) if g in PLATFORM_PERMISSION_GROUPS)

    if getattr(user, "is_superuser", False):
        return "platform_superadmin", raw_groups or STANDARD_PLATFORM_ROLES["platform_superadmin"]["default_groups"]

    if raw_role in LEGACY_PLATFORM_ROLE_MAP:
        canonical_role, mapped_groups = LEGACY_PLATFORM_ROLE_MAP[raw_role]
        # Prefer explicit DB permission_groups if already migrated/assigned, else mapped legacy defaults.
        if raw_role in STANDARD_PLATFORM_ROLES:
            effective_groups = raw_groups or STANDARD_PLATFORM_ROLES[raw_role]["default_groups"]
        else:
            effective_groups = raw_groups or mapped_groups
        return canonical_role, tuple(dict.fromkeys(effective_groups))

    return None, ()


def get_platform_capabilities(user) -> frozenset[str]:
    """Compute final capability set for a platform user (base role + permission groups)."""
    role, groups = resolve_platform_role_and_groups(user)
    if not role:
        return frozenset()
    if role == "platform_superadmin":
        return ALL_PLATFORM_CAPABILITIES

    caps = set(STANDARD_PLATFORM_ROLES[role]["base_capabilities"])
    for group_key in groups:
        group_def = PLATFORM_PERMISSION_GROUPS.get(group_key)
        if group_def:
            caps.update(group_def["capabilities"])
    return frozenset(caps)


def resolve_tenant_role_and_groups(user) -> tuple[str | None, tuple[str, ...]]:
    """Return canonical tenant role + effective tenant permission groups."""
    if not user or not getattr(user, "is_authenticated", False):
        return None, ()

    raw_role = getattr(user, "role", None)
    if raw_role in LEGACY_PLATFORM_ROLE_MAP or getattr(user, "is_superuser", False):
        if getattr(user, "_impersonating", False):
            return "organization_admin", ()
        return None, ()

    raw_groups = tuple(g for g in (getattr(user, "permission_groups", None) or []) if g in TENANT_PERMISSION_GROUPS)

    if raw_role == "tenant_admin":
        company = getattr(user, "company", None)
        if company is not None and getattr(company, "admin_id", None) == getattr(user, "id", None):
            return "owner", raw_groups
        return "organization_admin", raw_groups

    if raw_role in LEGACY_TENANT_ROLE_MAP:
        canonical_role, mapped_groups = LEGACY_TENANT_ROLE_MAP[raw_role]
        if raw_role in STANDARD_TENANT_ROLES and raw_role != "staff":
            effective_groups = raw_groups
        elif raw_role == "staff":
            # Newly created plain `staff` with explicit empty `[]` gets baseline only unless groups assigned
            # or legacy account hasn't been assigned groups yet (migrated accounts carry `basic_operations`).
            effective_groups = raw_groups
        else:
            effective_groups = raw_groups or mapped_groups
        return canonical_role, tuple(dict.fromkeys(effective_groups))

    return None, ()


def get_tenant_module_matrix(user) -> dict[str, dict[str, bool]]:
    """Compose effective tenant permission matrix:
    Layer A (standard role defaults) + Layer B (permission groups + custom org role + granular overrides).
    """
    matrix = {
        module: {action: False for action in CANONICAL_ACTIONS}
        for module in TENANT_MODULE_KEYS
    }
    role, groups = resolve_tenant_role_and_groups(user)
    if not role:
        return matrix

    role_matrix = STANDARD_TENANT_ROLES[role]["matrix"]
    for mod in TENANT_MODULE_KEYS:
        for act in CANONICAL_ACTIONS:
            if role_matrix.get(mod, {}).get(act):
                matrix[mod][act] = True

    # Layer B1: Tenant Permission Groups (additive)
    for group_key in groups:
        group_def = TENANT_PERMISSION_GROUPS.get(group_key)
        if not group_def:
            continue
        for mod, acts in group_def["matrix"].items():
            for act, allowed in acts.items():
                if allowed and mod in matrix and act in matrix[mod]:
                    matrix[mod][act] = True

    # Layer B2: OrganizationRole custom template attached to StaffProfile (if active)
    if role not in ("owner", "organization_admin"):
        try:
            staff_profile = getattr(user, "staff_profile", None)
        except Exception:
            staff_profile = None
        org_role = getattr(staff_profile, "organization_role", None) if staff_profile else None
        if org_role and getattr(org_role, "is_active", False) and isinstance(org_role.permissions, dict):
            for raw_mod, mod_perms in org_role.permissions.items():
                mod = normalize_module(raw_mod)
                if mod in matrix and isinstance(mod_perms, dict):
                    for raw_act, val in mod_perms.items():
                        act = normalize_action(raw_act)
                        if act in matrix[mod]:
                            matrix[mod][act] = bool(val)

    # Layer B3: User-level granular overrides (skip bypassing platform_administration or owner-only guards)
    granular = getattr(user, "granular_permissions", None)
    if isinstance(granular, dict) and role != "owner":
        for raw_mod, mod_perms in granular.items():
            mod = normalize_module(raw_mod)
            if mod in matrix and isinstance(mod_perms, dict):
                for raw_act, val in mod_perms.items():
                    act = normalize_action(raw_act)
                    if act in matrix[mod]:
                        matrix[mod][act] = bool(val)

    return matrix


def is_user_branch_scoped(user) -> bool:
    """Determine if a tenant user is restricted to assigned branches."""
    role, _ = resolve_tenant_role_and_groups(user)
    if role in ("owner", "organization_admin"):
        return False
    if getattr(user, "_impersonating", False):
        return False
    scope_type = getattr(user, "scope_type", None) or STANDARD_TENANT_ROLES.get(role, {}).get("default_scope", "organization")
    return scope_type == "branch"


def get_user_branch_ids(user) -> set[int]:
    """Resolve all active Branch IDs assigned to the tenant user (M2M + StaffProfile.branch)."""
    branch_ids: set[int] = set()
    company_id = getattr(user, "company_id", None)
    if not company_id or not getattr(user, "pk", None):
        return branch_ids

    if hasattr(user, "assigned_branches"):
        branch_ids.update(
            user.assigned_branches.filter(company_id=company_id, is_active=True).values_list("id", flat=True)
        )
    try:
        sp = getattr(user, "staff_profile", None)
    except Exception:
        sp = None
    if sp and getattr(sp, "branch_id", None) and getattr(sp, "company_id", None) == company_id:
        branch_ids.add(sp.branch_id)
    return branch_ids


def get_role_level(user) -> int:
    if getattr(user, "is_superuser", False):
        return STANDARD_PLATFORM_ROLES["platform_superadmin"]["level"]
    platform_role, _ = resolve_platform_role_and_groups(user)
    if platform_role:
        return STANDARD_PLATFORM_ROLES[platform_role]["level"]
    tenant_role, _ = resolve_tenant_role_and_groups(user)
    if tenant_role:
        return STANDARD_TENANT_ROLES[tenant_role]["level"]
    return 0


def can_assign_tenant_role(actor, target_role: str, target_groups=None, target_permissions=None) -> tuple[bool, str]:
    """Prevent privilege escalation on tenant user/role creation or update."""
    canonical_target = LEGACY_TENANT_ROLE_MAP.get(target_role, (target_role, ()))[0] if target_role else None
    if canonical_target not in STANDARD_TENANT_ROLES:
        return False, f"Invalid tenant role: {target_role}"

    actor_platform_role, _ = resolve_platform_role_and_groups(actor)
    is_impersonated_admin = bool(actor_platform_role and getattr(actor, "_impersonating", False))
    actor_role, _ = resolve_tenant_role_and_groups(actor)

    if not actor_role and not is_impersonated_admin:
        return False, "Only authorized tenant administrators can assign tenant roles."

    # Only an Owner can assign or transfer the Owner role.
    if canonical_target == "owner" and actor_role != "owner":
        return False, "Only the current Organization Owner can assign the owner role."

    if actor_role not in ("owner", "organization_admin"):
        return False, "Only Organization Owner or Organization Admin can manage roles."

    if target_groups:
        invalid_groups = [g for g in target_groups if g not in TENANT_PERMISSION_GROUPS]
        if invalid_groups:
            return False, f"Unknown tenant permission group(s): {', '.join(invalid_groups)}"

    # Organization Admin cannot grant permissions they themselves do not hold.
    if actor_role != "owner" and isinstance(target_permissions, dict):
        actor_matrix = get_tenant_module_matrix(actor)
        for raw_mod, mod_perms in target_permissions.items():
            mod = normalize_module(raw_mod)
            if mod == "platform_administration":
                return False, "Tenant users cannot receive platform administration permissions."
            if not isinstance(mod_perms, dict):
                continue
            for raw_act, val in mod_perms.items():
                if not val:
                    continue
                act = normalize_action(raw_act)
                if not actor_matrix.get(mod, {}).get(act, False):
                    return False, f"Privilege escalation blocked: you do not hold '{mod}:{act}'."

    return True, ""


def can_assign_platform_role(actor, target_role: str, target_groups=None) -> tuple[bool, str]:
    """Prevent privilege escalation for platform user invites and role assignments."""
    actor_role, _ = resolve_platform_role_and_groups(actor)
    if actor_role != "platform_superadmin":
        return False, "Only Platform Superadmin can manage platform roles."

    canonical_target = LEGACY_PLATFORM_ROLE_MAP.get(target_role, (target_role, ()))[0] if target_role else None
    if canonical_target not in STANDARD_PLATFORM_ROLES:
        return False, f"Invalid platform role: {target_role}"

    if target_groups:
        invalid_groups = [g for g in target_groups if g not in PLATFORM_PERMISSION_GROUPS]
        if invalid_groups:
            return False, f"Unknown platform permission group(s): {', '.join(invalid_groups)}"

    return True, ""


def build_migration_preview_row(user) -> dict:
    """Compute deterministic migration preview for an existing user record."""
    raw_role = getattr(user, "role", None)
    if getattr(user, "is_superuser", False) or raw_role in LEGACY_PLATFORM_ROLE_MAP:
        new_role, groups = LEGACY_PLATFORM_ROLE_MAP.get(raw_role, ("platform_superadmin", ()))
        if getattr(user, "is_superuser", False):
            new_role = "platform_superadmin"
            groups = STANDARD_PLATFORM_ROLES["platform_superadmin"]["default_groups"]
        return {
            "user_id": user.id,
            "username": user.username,
            "scope": "platform",
            "old_role": raw_role,
            "new_role": new_role,
            "permission_groups": list(groups),
            "scope_type": "platform",
            "status": "clean",
        }

    if raw_role == "tenant_admin":
        company = getattr(user, "company", None)
        if company and getattr(company, "admin_id", None) == user.id:
            new_role = "owner"
        else:
            new_role = "organization_admin"
        return {
            "user_id": user.id,
            "username": user.username,
            "scope": "tenant",
            "old_role": raw_role,
            "new_role": new_role,
            "permission_groups": [],
            "scope_type": "organization",
            "status": "clean",
        }

    if raw_role in LEGACY_TENANT_ROLE_MAP:
        new_role, groups = LEGACY_TENANT_ROLE_MAP[raw_role]
        scope_type = STANDARD_TENANT_ROLES[new_role]["default_scope"]
        return {
            "user_id": user.id,
            "username": user.username,
            "scope": "tenant",
            "old_role": raw_role,
            "new_role": new_role,
            "permission_groups": list(groups),
            "scope_type": scope_type,
            "status": "clean",
        }

    return {
        "user_id": user.id,
        "username": user.username,
        "scope": "unknown",
        "old_role": raw_role,
        "new_role": "viewer",
        "permission_groups": [],
        "scope_type": "organization",
        "status": "flagged_ambiguous",
    }


def get_role_catalog_payload(scope: str | None = None) -> dict:
    """Return structured catalog of standard roles, permission groups, and module registry."""
    modules_list = [
        {"key": key, "label": MODULE_META[key]["label"], "scope": MODULE_META[key]["scope"], "actions": list(MODULE_META[key]["actions"])}
        for key in CANONICAL_MODULES
        if scope is None or MODULE_META[key]["scope"] == scope
    ]
    platform_roles = [
        {
            "key": k,
            "label": v["label"],
            "description": v["description"],
            "level": v["level"],
            "default_groups": list(v["default_groups"]),
            "base_capabilities": sorted(v["base_capabilities"]),
        }
        for k, v in STANDARD_PLATFORM_ROLES.items()
    ]
    platform_groups = [
        {
            "key": k,
            "label": v["label"],
            "description": v["description"],
            "capabilities": sorted(v["capabilities"]),
        }
        for k, v in PLATFORM_PERMISSION_GROUPS.items()
        if k != "support_l2_legacy"
    ]
    tenant_roles = [
        {
            "key": k,
            "label": v["label"],
            "description": v["description"],
            "level": v["level"],
            "default_scope": v["default_scope"],
            "permissions": v["matrix"],
        }
        for k, v in STANDARD_TENANT_ROLES.items()
    ]
    tenant_groups = [
        {
            "key": k,
            "label": v["label"],
            "description": v["description"],
            "permissions": v["matrix"],
        }
        for k, v in TENANT_PERMISSION_GROUPS.items()
    ]
    return {
        "modules": modules_list,
        "actions": list(CANONICAL_ACTIONS),
        "platform_roles": platform_roles,
        "platform_permission_groups": platform_groups,
        "tenant_roles": tenant_roles,
        "tenant_permission_groups": tenant_groups,
    }
