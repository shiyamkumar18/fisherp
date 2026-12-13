# FisherP API and URL inventory

**Audit snapshot:** 2026-11-15
**Source:** Current `config/urls.py`, app `urls.py` files, active React `src/App.jsx`, and source-level view declarations.

## Runtime and authentication caveat

No live application was reachable during this audit: Docker Desktop’s engine was down, localhost ports 8000/5173/8080 were closed, and Django is not installed in the local Python environment. The inventory below is derived from source; it is not a live OpenAPI response or successful HTTP test.

DRF’s configured default permission is `IsAuthenticated` with JWT and session authentication. Individual views override it. Public exceptions include login/registration/OTP/invite acceptance, health endpoints, root API info, documentation, and the Stripe webhook. Platform APIs generally require authentication plus a platform role. ModelViewSet action support is indicated by the view class; serializer schemas and undocumented parameters could not be runtime-resolved.

## Frontend routes and browser URLs

`frontend/src/main.jsx` renders `frontend/src/App.jsx`, whose active React routes are:

| UI | Route |
|---|---|
| Landing | `/` |
| Login / registration | `/login`, `/register` |
| Tenant dashboard | `/dashboard` |
| Tenant modules | `/dashboard/orders`, `/dashboard/sales`, `/dashboard/sales/new`, `/dashboard/sales/:id`, `/dashboard/purchases`, `/dashboard/purchases/new`, `/dashboard/purchases/:id`, `/dashboard/products`, `/dashboard/inventory`, `/dashboard/suppliers`, `/dashboard/customers`, `/dashboard/payments`, `/dashboard/payments/:id`, `/dashboard/reports`, `/dashboard/profile`, `/dashboard/settings`, `/dashboard/support` |
| Platform dashboard/admin | `/admin`, `/admin/dashboard`, `/admin/companies`, `/admin/subscriptions`, `/admin/subscriptions/:id`, `/admin/users`, `/admin/support`, `/admin/revenue`, `/admin/security`, `/admin/diagnostics`, `/admin/growth`, `/admin/alerts` |
| Not found | `/404` and unmatched paths redirect to `/404` |

The role guard allows `platform_operator`, `platform_support`, and the legacy `platform_super_admin` for `/admin/*`; the tenant application guard is authentication-based. Some feature route files declare additional top-level URLs but are not wired into active `App.jsx`.

## Root Django routes

| Method | URL | Purpose / access |
|---|---|---|
| GET | `/api/` | API-running JSON response; public |
| GET | `/api/schema/` | OpenAPI schema; `AllowAny` |
| GET | `/api/docs/` | Swagger UI; `AllowAny` |
| GET | `/api/redoc/` | ReDoc; `AllowAny` |
| GET/POST | `/django-admin/` and descendants | Django admin; staff/superuser rules |
| GET/POST | `/platform-admin/` and descendants | Custom platform admin; platform operator/support or superuser |
| GET/POST | `/login/` | Unified login page/API view; public |
| GET/POST | `/platform/login/` | Platform login page/API view; public login |
| GET | `/register/` | SPA entry point |
| GET/POST | `/<tenant_slug>/login/` | Tenant login page/API view |
| GET/POST | `/<tenant_slug>/register/` | Tenant registration page/API view |
| GET | `/dashboard/` | Dashboard admin site |
| GET/POST | `/api-auth/login/`, `/api-auth/logout/` | DRF session authentication UI |
| GET | `/health/`, `/health/live/`, `/health/ready/` | Public liveness/readiness checks |
| GET | `/health/postgres/` | PostgreSQL health; `IsAdminUser` |

URLs may be served by the React SPA fallback when no earlier Django route matches. Slash handling and runtime behavior were not HTTP-tested.

## Authentication and account APIs

The API base path is `/api/` (the React client defaults to `/api`).

| Method | Endpoint | Purpose and request/response notes |
|---|---|---|
| POST | `/api/login/` | Public multi-identifier login; body `{identifier, password}`; JWT `access`, `refresh`, and user payload |
| POST | `/api/register/` | Public company/tenant-admin registration; accepts name/email/phone/company and password confirmation; returns user/message |
| POST | `/api/send-otp/` | Public phone OTP request; phone and purpose |
| POST | `/api/verify-otp/` | Public OTP verification; phone, OTP, optional verification ID |
| POST | `/api/auth/login/` | Frontend’s actual login API; body email or username, password, optional company identifier; JWT and role/user metadata |
| POST | `/api/auth/logout/` | Blacklists supplied refresh token |
| POST | `/api/auth/logout/session/` | Django session logout |
| POST | `/api/auth/token/refresh/` | SimpleJWT token refresh; body contains refresh token |
| POST | `/api/auth/register/` | Legacy user/tenant registration |
| GET, PUT | `/api/auth/profile/` | Authenticated current-user profile |
| POST | `/api/auth/change-password/` | Authenticated change; old and new password |
| GET | `/api/auth/users/` | Authenticated user list; view performs its own access checks |
| GET, POST, PUT, DELETE | `/api/auth/tenant-users/` | Authenticated tenant user management |
| POST | `/api/impersonate/` | Platform impersonation API; platform-specific permission |
| GET, POST | `/api/platform/login/` | Public platform login page/API |
| GET, POST | `/api/auth/platform-login/` | Legacy platform-login alias |
| POST | `/api/auth/google/` | Google social login endpoint |
| GET/POST | `/api/login/<tenant_slug>/` | Tenant-specific login |
| GET/POST | `/api/register/<tenant_slug>/` | Tenant-specific registration |
| POST | `/api/auth/2fa/setup/`, `/api/auth/2fa/verify/`, `/api/auth/2fa/disable/` | Authenticated 2FA operations |
| GET, DELETE | `/api/auth/sessions/` | List/revoke current user’s tracked sessions |
| POST | `/api/platform/invite/` | Platform-super-admin staff invitation |
| POST | `/api/platform/invite/accept/` | Public token-based invitation acceptance |
| GET, PUT | `/api/companies/`, `/api/companies/details/` | Authenticated company details/update; both URLs use `CompanyDetailsView` |
| GET | `/api/permissions/roles/` | Authenticated role list with permission matrix |
| GET | `/api/permissions/roles/<role_name>/` | Authenticated role permission matrix |
| GET | `/api/permissions/check/?module=<module>&action=<action>` | Authenticated permission decision; both query parameters are required |

There is no public forgot/reset-password endpoint in the inspected account URL configuration. Authenticated change-password and a privileged platform tenant-reset endpoint are separate.

**Frontend integration mismatches:** the React app posts to `/api/auth/login/`, not the newer `/api/login/`. The Google button targets `/api/auth/google/login/`, while the backend declares `/api/auth/google/`. `Company.login_url`/`register_url` construct `/login/<slug>/` and `/register/<slug>/`, but Django declares `/<slug>/login/` and `/<slug>/register/`.

## Tenant trading APIs

`business.trading.urls` is included twice: at `/api/` and at `/api/trading/`. The same resources/actions are therefore mounted at both prefixes.

| Resource base | Methods | Additional declared actions |
|---|---|---|
| `fish-categories/` | ModelViewSet CRUD (`GET` list/detail, `POST`, `PUT`, `PATCH`, `DELETE`) | No custom action declared |
| `fish/` | ModelViewSet CRUD; write actions additionally restrict roles | `POST {id}/toggle_active/`; `GET by_category/`, `statistics/`; standard category, unit type, active-state filters, search, ordering, pagination |
| `suppliers/` | ModelViewSet CRUD with role-specific view/edit/delete permissions | `POST {id}/update_credit/`, `verify/`, `update_outstanding/`, `record_payment/`; `GET {id}/payment_summary/`, `with_outstanding/`, `overdue_payments/` |
| `buyers/` | ModelViewSet CRUD | `POST {id}/update_credit/`, `mark_preferred/` |
| `purchase-batches/` | ModelViewSet CRUD | `GET {id}/sales_summary/`; `POST {id}/update_quality/`, `change_state/` |
| `sales/` | ModelViewSet CRUD | `POST {id}/record_payment/`, `mark_delivered/`, `process_return/` |
| `payments/` | ModelViewSet CRUD | `POST {id}/submit_approval/`, `approve/`, `mark_paid/`, `reverse/`, `cancel/` |
| `inventory/` | ModelViewSet CRUD | `POST {id}/update_temperature/`, `move_stock/`; `GET low_stock/`, `expiring_soon/` |
| `market-prices/` | ModelViewSet CRUD | `POST bulk-upload/`; `GET analytics/`, `suggestions/` |
| `stock-movements/` | ReadOnlyModelViewSet (`GET` list/detail) | No writes |
| `whatsapp-config/` | ModelViewSet CRUD | No additional action declared in inspected URL/view |
| `whatsapp-logs/` | ReadOnlyModelViewSet (`GET` list/detail) | No writes |

Additional trading APIViews:

| Method | Endpoint under `/api/` (also `/api/trading/`) | Purpose |
|---|---|---|
| POST | `purchase/` | Create purchase |
| POST | `voice/parse/` | Parse voice purchase/action input |
| GET | `price-history/<fish_id>/` | Fish price history |
| GET | `check-duplicate/<fish_id>/` | Duplicate purchase check |
| GET | `suppliers-recent/` | Supplier suggestions |
| GET | `analytics/profit-loss/`, `sold-vs-remaining/`, `demand-trend/`, `batch-performance/`, `loss-analysis/`, `payment-analysis/`, `price-trend/`, `profit-trend/`, `smart-insights/`, `dashboard-summary/` | Trading analytics/report JSON |

Tenant trading views use authentication, queryset scoping, and role checks in source. `QuerysetProtectionMixin` scopes tenant users with `for_user` and requires platform users to impersonate a tenant. The checked-in company-isolation tests cover fish list/detail behavior; runtime tests were not run.

## Dashboard and reporting APIs

Mounted under `/api/`; these are read-oriented GET endpoints returning JSON analytics. Exact response fields vary by view. The default DRF pagination setting is 25 rows where pagination applies.

`/api/dashboard/` and:

`financial-overview/`, `sales-trend/`, `fish-sales-trend/`, `outstanding-collections/`, `inventory-health/`, `daily-purchase-vs-sales/`, `payment-collection-trend/`, `market-price-trend/`, `monthly-revenue/`, `profit-margin-trend/`, `top-buyers/`, `top-fish/`, `sales-by-payment/`, `profit-loss-receivable/`, `sold-vs-remaining/`, `fish-demand-trend/`, `inventory-overview/`, `inventory-by-category/`, `batch-profit-margin/`, `payment-cashflow/`, `payment-summary/`, `credit-customers/`, `operational/`, `risk-alerts/`, `admin/`, `overview/`, `today/`, `monthly/`, `yearly/`, `profit/by-purchase-type/`, `profit/by-place/`, `profit/by-fisherman/`, `profit/by-fish-type/`, `pending-payments/`, `tenant/`, `batch/`, `filters/`.

The simple dashboard endpoint is `GET /api/dashboard/` (same prefix as above). The route list also includes `GET /api/dashboard/` and dashboard subpaths; query/filter parameters are view-specific.

## Subscription and billing APIs

Mounted under `/api/`; authenticated by default except payment-provider callbacks as explicitly configured in their views.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/tiers/`, `/api/subscriptions/tiers/` | Subscription tiers |
| GET | `/api/subscriptions/addons/` | Available add-ons |
| POST | `/api/subscriptions/addons/purchase/`, `/api/subscriptions/addons/cancel/` | Add-on operations |
| GET | `/api/subscriptions/current/` | Current user subscription |
| POST | `/api/subscriptions/create/`, `/api/subscriptions/checkout/` | Create subscription / checkout |
| POST/PUT | `/api/subscriptions/update/`, `/api/subscriptions/upgrade/` | Update/upgrade |
| GET | `/api/subscriptions/check-feature/`, `/api/subscriptions/my-entitlements/` | Feature and entitlement lookup |
| POST | `/api/subscriptions/webhook/stripe/` | Stripe webhook |
| Router CRUD | `/api/subscriptions/`, `/api/subscriptions/<id>/` | Subscription ViewSet |
| Router read-only | `/api/subscription-tiers/`, `/api/subscription-tiers/<id>/` | Subscription tier ViewSet |
| POST | `/api/platform/advanced-subscriptions/<id>/{override,suspend,reactivate}/` | Platform subscription actions |
| GET | `/api/platform/advanced-subscriptions/<id>/usage/` | Platform subscription usage |
| GET | `/api/platform/advanced-subscriptions/tenant/<tenant_id>/` | Platform tenant subscription lookup |

## Platform management APIs

Both `saas_admin.urls` and `platform_mgr.urls` are mounted at `/api/platform/`. The platform management views generally require `IsAuthenticated` plus `IsPlatformOperatorOrReadOnlySupport`; some operations require the stricter operator permission.

### `saas_admin` route set

| Method | Endpoint suffix under `/api/platform/` |
|---|---|
| GET | `dashboard/`, `tenants/`, `tenants/<tenant_id>/`, `subscriptions/`, `features/`, `impersonate/status/`, `impersonate/active/`, `search/`, `audit/`, `audit/impersonation/`, `activity/`, `health/`, `tiers/`, `tiers/<tier_id>/`, `activity-heatmap/`, `billing-history/`, `error-tracking/`, `backup-status/` |
| POST | `subscriptions/`, `tiers/`, `tenants/<tenant_id>/suspend/`, `subscriptions/<tenant_id>/extend/`, `features/<tenant_id>/`, `impersonate/<tenant_id>/start/`, `impersonate/end/`, `tenants/<tenant_id>/reset-password/`, `tenants/<tenant_id>/force-logout/`, `tenants/<tenant_id>/notify/` |
| PATCH | `tenants/<tenant_id>/`, `tiers/<tier_id>/` |

### `platform_mgr` route set

| Method | Endpoint suffix under `/api/platform/` |
|---|---|
| GET | `statistics/`, `tenants/`, `subscriptions/`, `activity-heatmap/`, `billing-history/`, `error-tracking/`, `diagnostics/health/`, `diagnostics/services/`, `diagnostics/incidents/`, `diagnostics/tenants/`, `diagnostics/jobs/`, `growth/kpis/`, `growth/funnel/`, `growth/kanban/`, `growth/tenants/`, `growth/plans/`, `growth/actions/`, `staff/kpis/`, `staff/directory/`, `staff/hierarchy/`, `staff/invites/`, `notifications/kpis/`, `notifications/broadcasts/`, `notifications/analytics/`, `backup-status/`, `impersonation/`, `audit-logs/`, `security/kpi/`, `security/incidents/`, `security/login-intelligence/`, `security/impersonation-war-room/`, `enterprise/revenue/`, `enterprise/billing/failed/`, `enterprise/revenue/tenants/`, `enterprise/churn/prediction/`, `enterprise/search/`, `enterprise/tenant/<tenant_id>/intelligence/` |
| POST also supported | `tenants/`, `subscriptions/`, `diagnostics/services/`, `diagnostics/incidents/`, `diagnostics/jobs/`, `growth/tenants/`, `staff/invites/`, `staff/actions/`, `notifications/broadcasts/`, `notifications/actions/`, `impersonation/`, `security/incidents/`, `security/impersonation-war-room/<id>/`, `enterprise/billing/failed/` |
| ViewSet CRUD/actions | `advanced-subscriptions/`; its extra actions are `POST <id>/override/`, `POST <id>/suspend/`, `POST <id>/reactivate/`, `GET <id>/usage/`, and `GET tenant/<tenant_id>/` |

Repeated paths in these two includes—such as `dashboard/`, `tenants/`, `subscriptions/`, `activity-heatmap/`, `billing-history/`, `error-tracking/`, and `backup-status/`—are ambiguous. Django resolves the first matching pattern, so the first include may shadow the later one. Resolve the duplicate mounts before treating both implementations as independently reachable.

## Organization, notifications, audit, support, and voice

| API base | Resources / methods | Extra declared actions |
|---|---|---|
| `/api/organization/` | Router resources `branches`, `departments`, `shifts`, `roles`, `staff`, `approval-workflows`, `approval-records`, `access-policies`; ViewSet list/detail/create/update/delete where provided | `staff/<id>/deactivate/`, `staff/<id>/reset_password/`, `approval-records/<id>/approve/`, `reject/` |
| `/api/notifications/` | `inbox` and `preferences` routers | `GET inbox/unread_count/`; `POST inbox/<id>/mark_read/`, `mark_all_read/` |
| `/api/audit/` | `timeline` read-only ViewSet (`GET` list/detail) | No writes |
| `/api/support/` | `tickets` ModelViewSet (CRUD) | `GET tickets/war_room_metrics/`; `POST tickets/<id>/{add_message,assign,escalate,resolve,close,impersonate}/` |
| `/api/voice/` | `sessions` and `commands` ModelViewSets; `settings`, `analytics`, `aliases` custom ViewSets | Session `POST <id>/end_session/`, `GET active_session/`; command `POST process/`, `confirm/`, `clarify/`, `GET history/`; settings `GET retrieve_settings/`, `POST update_settings/`; analytics `GET statistics/`; aliases `GET list_aliases/`, `POST add_alias/` |

DRF routers also generate their normal `api-root`/format routes. ViewSets and serializers define exact request/response fields; these could not be materialized from OpenAPI because Django dependencies were unavailable.

## Request parameters, response formats, and CRUD summary

- Login: JSON credentials; JWT token response and user metadata. Never place passwords/tokens in URLs.
- Registration: JSON fields are defined in the registration view; successful creation returns user/message data.
- Permission check: `GET /api/permissions/check/?module=<module>&action=<action>` returns `{module, action, allowed}`. Role list/detail return permission matrices.
- List/filter APIs: DRF page-number pagination defaults to 25; applicable filter/search/order fields are declared on each viewset (for example fish category/type/active, search, ordering).
- CRUD: router-backed `ModelViewSet`s provide the supported collection/detail verbs; `ReadOnlyModelViewSet`s are GET-only. Explicit APIViews expose only their implemented methods, as listed above.
- Most analytics are GET JSON; exact parameters/fields differ by view and require generated schema or view-level inspection for a fully field-by-field contract.

## OpenAPI, Swagger, and DRF browsable API

- OpenAPI: `GET /api/schema/`
- Swagger UI: `GET /api/docs/`
- ReDoc: `GET /api/redoc/`
- DRF session login: `/api-auth/login/`

The docs views explicitly set `AllowAny`, so they are public in this source configuration. The README’s statement that they require authentication does not match the URL view classes.
