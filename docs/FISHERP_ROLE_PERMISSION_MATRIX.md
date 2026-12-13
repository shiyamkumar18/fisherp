# FisherP role and permission matrix

This matrix describes the current code paths; it is not a promise that every role has a dedicated frontend dashboard. The demo seed assigns existing `User.role` values and does not create new roles, alter the RBAC implementation, or grant extra access.

## Platform roles

All roles below are in `PLATFORM_ROLES`, so the user model marks them as platform users and clears their company association. Only `platform_operator` receives Django superuser status in the demo seed.

| Role | Intended scope in code | Platform UI/API notes | Demo account |
|---|---|---|---|
| `platform_operator` | Platform operations | Platform operator APIs; active platform UI allows this role | `superadmin` |
| `platform_support` | Support operations | Read-only-support permission on several platform APIs; active platform UI allows this role | `platformadmin` |
| `platform_devops` | Platform DevOps | Platform role exists; no active frontend dashboard route | `platform_devops_demo` |
| `platform_finance` | Platform finance | Platform role exists; no active frontend dashboard route | `platform_finance_demo` |
| `platform_billing` | Platform billing | Platform role exists; no active frontend dashboard route | `platform_billing_demo` |
| `platform_support_manager` | Support management | Platform role exists; no active frontend dashboard route | `platform_support_manager_demo` |
| `platform_customer_success` | Customer success | Platform role exists; no active frontend dashboard route | `platform_customer_success_demo` |
| `platform_sales_manager` | Platform sales | Platform role exists; no active frontend dashboard route | `platform_sales_manager_demo` |
| `platform_onboarding` | Onboarding | Platform role exists; no active frontend dashboard route | `platform_onboarding_demo` |
| `platform_support_l2` | Support L2 | Platform role exists; no active frontend dashboard route | `platform_support_l2_demo` |
| `platform_support_l1` | Support L1 | Platform role exists; no active frontend dashboard route | `platform_support_l1_demo` |

Important: `check_module_permission()` currently grants module-level permissions to any `is_platform_user`; individual APIs may apply stricter role-specific permission classes. Do not treat the broad helper result as a grant to every platform API. The frontend `ProtectedAdminRoute` allows only `platform_operator`, `platform_support`, and the legacy `platform_super_admin` alias.

## Tenant roles

Tenant roles have `is_platform_user=False` and must have a company. The `check_module_permission()` helper uses a built-in fallback when the user has no `tenant_role` assignment. Direct API view permissions can impose additional rules.

| Role | Current fallback permissions / role behavior | Demo account |
|---|---|---|
| `tenant_admin` | Broad tenant access; delete is limited to tenant admin | `owner_demo`, `orgadmin_demo` |
| `accountant` | View sales, purchases, inventory, customers, and suppliers; financial/payment view, edit, and create; direct API rules may narrow writes | `accountant_demo` |
| `finance_manager` | View and edit payments/financials | `finance_manager_demo` |
| `purchase_manager` | View, create, and edit purchases and suppliers | `purchase_demo` |
| `sales_staff` | Legacy alias; normalized by `User.save()` to `trader` | Not seeded separately |
| `trader` | View, create, and edit sales/customers; view inventory, purchases, suppliers | `sales_demo` |
| `inventory_manager` | View, create, and edit inventory | `inventory_demo` |
| `auction_manager` | Role value exists; no matching module fallback in `check_module_permission()` | `auction_manager_demo` |
| `branch_manager` | Broad sales, purchase, inventory, customer, supplier, payment and financial operations; no delete except tenant admin | `manager_demo` |
| `supervisor` | Sales, purchase, inventory, customer and supplier view/create/edit fallback | `supervisor_demo` |
| `store` | View, create, and edit purchases, inventory, suppliers | `store_demo` |
| `staff` | Role value exists; no matching module fallback in `check_module_permission()` | `staff_demo` |
| `viewer` | View-only fallback | `viewer_demo` |

The `permissions.Role` / `RolePermission` tables are separate from `User.role`. The seed command does not assign a `tenant_role` FK; the audited API permission helper uses the role-string fallback in that case. If a tenant role is attached later, its DB-driven permission rows take precedence.

## Role field versus account concepts

- Business Owner and Organization Admin both map to `tenant_admin`; FisherP has no distinct owner role. The demo accounts are separate users with equivalent role permissions.
- Manager maps to the existing `branch_manager` role.
- Sales Executive maps to `trader` (the legacy `sales_staff` value normalizes to this).
- Purchase Executive maps to `purchase_manager`.
- Super Admin maps to `platform_operator` plus `is_superuser=True`.
- Platform Admin maps to `platform_support`, not to a newly invented role and not to a superuser.
- Supplier, Customer/Buyer, and Delivery Personnel are not login roles in `User.role`; they are business records or unsupported concepts, not seedable login accounts.
- Django `is_staff` is computed by `User.save()` for superusers, platform operators, platform support, and tenant admins. It does not by itself grant application role access. Only the `superadmin` demo user is a superuser.

## Verification limits

Automated tests in `saas_platform.accounts.tests.test_seed_demo_users` are designed to authenticate all generated profiles through `/api/auth/login/`, check role-level helper outcomes and verify cross-company fish isolation. They must be run against the development test database before claiming the accounts work.

The active login page routes `platform_operator` and `platform_support` to `/admin/dashboard`. Other platform specialist roles have no authorized active frontend dashboard; the login page displays this limitation rather than broadening the platform admin guard. Tenant dashboard route/navigation checks and backend endpoint permissions are separate controls.
