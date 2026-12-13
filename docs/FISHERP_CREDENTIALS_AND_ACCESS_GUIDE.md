# FisherP credentials and access guide

**Audit snapshot:** 2026-11-15
**Scope:** Current workspace source, root Compose configuration, local `.env` variable presence (values withheld), and `fish-trading-saas/backend/db.sqlite3` opened read-only. This is not a verified inventory of the configured PostgreSQL database.

## 1. Application architecture and runtime status

The project is a React/Vite SPA, Django/DRF API, PostgreSQL application with Redis/Celery support. Django settings select PostgreSQL and require `SECRET_KEY`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, and `DB_HOST`. The root development Compose stack uses services named `postgres`, `web`, `redis`, `celery`, `celery-beat`, and `frontend`; it does not define `db` or `backend` services.

The requested running-system inspection could not be completed:

- Docker Desktop's engine was unavailable (`docker compose ps` could not connect).
- `localhost:5432`, `:8000`, `:5173`, and `:8080` were not accepting connections.
- There is no open database in the DBConvert viewer.
- Local Python does not have Django installed (`manage.py check` fails at import); tests, URL resolution, and live authentication requests were therefore not run.
- A local SQLite file exists, but it is not the database configured by the current Django settings. Its read-only results are reported separately in [FISHERP_DATABASE_INVENTORY.md](./FISHERP_DATABASE_INVENTORY.md).

The worktree already contained numerous unrelated modifications before this audit. Findings describe the current working tree, not necessarily the last committed version. No account, password, database, or source records were changed by this audit.

## 2. Actual user types

The custom Django user is `saas_platform.accounts.User` (`AUTH_USER_MODEL = "accounts.User"`). Its role field is `User.role`; Django account flags are `is_active`, `is_staff`, and `is_superuser`; tenant association is `company` and optional `tenant_role`. Platform/tenant roles are choices in the source model, not proof that accounts with those roles exist.

| Implemented role value | User type / intended scope | Login and dashboard |
|---|---|---|
| `platform_operator` | Platform operator; platform-level operations | Shared login; platform UI `/admin/dashboard`; platform Django admin `/platform-admin/` |
| `platform_devops` | Platform DevOps | Shared login is defined; the main admin UI does not allow this role |
| `platform_finance` | Platform finance | Shared login is defined; the main admin UI does not allow this role |
| `platform_billing` | Platform billing | Shared login is defined; the main admin UI does not allow this role |
| `platform_support_manager` | Platform support management | Shared login is defined; the main admin UI does not allow this role |
| `platform_customer_success` | Platform customer success | Shared login is defined; the main admin UI does not allow this role |
| `platform_sales_manager` | Platform sales | Shared login is defined; the main admin UI does not allow this role |
| `platform_onboarding` | Platform onboarding | Shared login is defined; the main admin UI does not allow this role |
| `platform_support_l2` | Platform support L2 | Shared login is defined; the main admin UI does not allow this role |
| `platform_support_l1` | Platform support L1 | Shared login is defined; the main admin UI does not allow this role |
| `platform_support` | Platform support; read-only support is explicitly granted in several admin APIs | Shared login; `/admin/dashboard` and `/platform-admin/` |
| `tenant_admin` | Tenant/company administrator | Shared login; tenant dashboard `/dashboard`; tenant-scoped management |
| `accountant` | Tenant finance/accounting | Shared login; `/dashboard`; financial permissions are defined |
| `finance_manager` | Tenant finance management | Shared login; `/dashboard`; role/permission matrix |
| `purchase_manager` | Tenant purchasing | Shared login; `/dashboard`; role/permission matrix |
| `sales_staff` | Legacy sales role; normalized to `trader` on user save | Shared login; `/dashboard` |
| `inventory_manager` | Tenant inventory | Shared login; `/dashboard`; role/permission matrix |
| `auction_manager` | Tenant auction operations | Shared login; `/dashboard`; role/permission matrix |
| `branch_manager` | Tenant branch management | Shared login; `/dashboard`; role/permission matrix |
| `supervisor` | Tenant supervision | Shared login; `/dashboard`; role/permission matrix |
| `trader` | Tenant sales/trading | Shared login; `/dashboard`; sales-specific permission helpers |
| `store` | Tenant store/inventory; legacy `store_accounts` normalizes to this role | Shared login; `/dashboard`; inventory/purchase permission helpers |
| `staff` | General tenant staff | Shared login; `/dashboard`; role/permission matrix |
| `viewer` | Read-oriented tenant user | Shared login; `/dashboard`; role/permission matrix |

The documented frontend screens do not prove every role has access to every API. In particular, the active platform admin route guard accepts only `platform_operator`, `platform_support`, and the legacy value `platform_super_admin`; the custom platform Django admin site allows `platform_operator`, `platform_support`, or a Django superuser. Other platform roles are present in the role choices but are not accepted by those admin UIs.

`platform_super_admin` is a legacy alias, not a current role choice. Saving it normalizes to `platform_operator`. A Django superuser is a separate `is_superuser=True` flag; the model save hook makes it a platform operator, clears its company, and sets `is_staff=True`. Tenant business entities such as suppliers and buyers/customers are models, not separate login types in the implemented user-role list.

The local permission matrix contains 14 `permissions.Role` rows (including “System Admin”, “Tenant Admin”, “Accountant”, “Trader”, and others). These are RBAC matrix records, not user accounts or the `User.role` enum.

## 3. Existing account inventory and admin account

**Local SQLite snapshot only:** `accounts_user` has 0 rows, so there are 0 active users, 0 inactive users, 0 staff users, 0 Django superusers, and 0 users with or without a business association. `companies_company` also has 0 rows. There are no account usernames or emails to report from that file.

This does **not** establish the user count of PostgreSQL: that server was unreachable. Do not treat the SQLite result as the live FisherP account inventory.

No superuser was created during this audit. Once the intended PostgreSQL stack is running and you approve creating one, the project’s actual Compose service name is `web`:

```powershell
docker compose exec web python manage.py createsuperuser
```

The Django admin URL configured in `config/urls.py` is:

- `http://localhost:8000/django-admin/` (not `/admin/`)
- Platform custom admin: `http://localhost:8000/platform-admin/`
- Frontend platform administration: `http://localhost:5173/admin/dashboard`

The main Django admin requires Django staff access; the platform admin site additionally applies its role check. Neither URL was live during this audit.

## 4. Login, logout, registration, and password recovery

| Function | Actual route in source | Notes |
|---|---|---|
| React login page | `/login` | Active route in `frontend/src/App.jsx`; email/password form, optional company name |
| Django login page route | `/login/` | `UnifiedLoginView` serves the SPA for the general route |
| Platform login page | `/platform/login/` | Django route to `PlatformLoginView`; separate from the active React routes |
| Frontend login API | `POST /api/auth/login/` | The active frontend calls this legacy unified login. Accepts `email` or `username`, password, and optional company identifier; responds with JWT data. |
| Multi-identifier login API | `POST /api/login/` | Separate `MultiIdentifierLoginView`; accepts an `identifier` and password and documents email/phone/company matching. The active React form does not call it. |
| Platform login API | `POST /api/platform/login/` | Platform-specific API; a legacy alias also exists at `/api/auth/platform-login/`. |
| Logout | `POST /api/auth/logout/` | Refresh-token blacklist endpoint; frontend sends the refresh token. |
| Token refresh | `POST /api/auth/token/refresh/` | SimpleJWT refresh endpoint. |
| React registration page | `/register` | Active frontend page; calls `POST /api/register/`. |
| Registration API | `POST /api/register/` | `SimpleRegistrationView`; creates a company and first `tenant_admin`. Company starts unverified; source still has a TODO for verification email. |
| Legacy registration API | `POST /api/auth/register/` | Different registration flow (`UserRegistrationView`). |
| Tenant login API | `GET/POST /api/login/<tenant_slug>/` | API-level tenant login route. |
| Tenant login page | `/<tenant_slug>/login/` | Root Django URL pattern. `Company.login_url` instead constructs `/login/<slug>/`, which does not match that route. |
| Tenant registration API | `GET/POST /api/register/<tenant_slug>/` | Tenant-specific API route. |
| Tenant registration page | `/<tenant_slug>/register/` | Root Django URL pattern. `Company.register_url` instead constructs `/register/<slug>/`. |
| Change password | `POST /api/auth/change-password/` | Authenticated; requires old and new password in request body. |
| Password reset | No public/self-service reset route found | Platform support has a protected tenant reset API at `POST /api/platform/tenants/<tenant_id>/reset-password/`; Django management command is the safe local operator alternative below. |
| Phone OTP | `POST /api/send-otp/`, `POST /api/verify-otp/` | Public API routes; no phone-first active React login route found. |
| Two-factor | `POST /api/auth/2fa/setup/`, `/verify/`, `/disable/` | Authenticated API views. |
| Google login | `/api/auth/google/` | `GoogleLogin` is wired here. Active frontend instead redirects to `/api/auth/google/login/`, which is not declared in the inspected URL configuration. Google client credentials are also absent from the root `.env` and templates inspected. |

**Registration does not create every role type.** The active public registration flow creates a company’s first `tenant_admin`. Platform staff use an invite flow; other tenant roles are managed through staff/user APIs. Source password validation is inconsistent: settings require 12 characters, while the public registration and change-password views accept 8, and invite acceptance also has an 8-character minimum.

To reset an account after connecting to the correct database, use Django’s interactive command (do not put a password on a command line):

```powershell
docker compose exec web python manage.py changepassword <username>
```

The command prompts for a new password. Never copy a password hash, token, or secret into support logs or this report.

## 5. Frontend and administration URLs

The active React router is `frontend/src/App.jsx`. Its implemented routes are:

- Public: `/`, `/login`, `/register`, `/404`.
- Tenant application (protected): `/dashboard`, `/dashboard/orders`, `/dashboard/sales`, `/dashboard/sales/new`, `/dashboard/sales/:id`, `/dashboard/purchases`, `/dashboard/purchases/new`, `/dashboard/purchases/:id`, `/dashboard/products`, `/dashboard/inventory`, `/dashboard/suppliers`, `/dashboard/customers`, `/dashboard/payments`, `/dashboard/payments/:id`, `/dashboard/reports`, `/dashboard/profile`, `/dashboard/settings`, `/dashboard/support`.
- Platform application (protected): `/admin`, `/admin/dashboard`, `/admin/companies`, `/admin/subscriptions`, `/admin/subscriptions/:id`, `/admin/users`, `/admin/support`, `/admin/revenue`, `/admin/security`, `/admin/diagnostics`, `/admin/growth`, `/admin/alerts`.

Other routing modules under `frontend/src/features` declare paths that are not wired into the active `App.jsx` (for example top-level `/products`, `/inventory`, `/suppliers`, `/purchases`, and `/app/orders`). `frontend/src/app/router.jsx` is a separate route implementation and is not the one rendered by `main.jsx`.

Backend/admin URLs configured in `config/urls.py`:

- `/django-admin/`: standard Django admin.
- `/platform-admin/`: role-checked platform Django admin.
- `/dashboard/`: dashboard admin site.
- `/api/docs/`, `/api/redoc/`, `/api/schema/`: Swagger UI, ReDoc, OpenAPI schema.
- `/health/`, `/health/live/`, `/health/ready/`, `/health/postgres/`: health checks.
- `/api-auth/login/` and `/api-auth/logout/`: DRF session-auth pages.

## 6. Demo and seed data

The local DB has no demo users or business data. Source includes:

- `setup_groups_and_permissions`: seeds role and permission matrix data; the SQLite snapshot contains 14 roles, 210 permissions, and 715 role-permission rows.
- `create_default_users`: local/development-only default-user command. It contains fixed demo passwords in source (not reproduced here), sets those passwords again when syncing existing demo users, and refuses to run when `DEBUG=False`. Do not run it against a shared or production database.
- `seed_demo_data` under `business/trading/management/commands`: demo company/trading-data generator with a destructive `--reset` option. It was not run. Use only on a disposable development database after reviewing its effects; never pass `--reset` against data you want to keep.
- `seed_demo_users`: safer new development-only command documented in [FISHERP_DEMO_USER_GUIDE.md](./FISHERP_DEMO_USER_GUIDE.md). It generates per-account random passwords, preserves existing passwords by default, requires a development opt-in, and has not been run because Docker/PostgreSQL were unavailable.
- Test factories/fixtures create test-only accounts and data; they are not production credentials.

Do not run either seed command just to discover whether it is safe: seed commands write records. The local SQLite file currently has no business records, but it is not the configured live database.

## 7. Environment and credential status

No secret values are included below. The root `.env` exists, is absent from `git status`, and has non-empty, non-placeholder entries for its listed keys. Presence does not prove validity, strength, or PostgreSQL connectivity. The local `.env` has `DEBUG=True`; keep that strictly in development. The example templates contain placeholders and must not be used unchanged.

| Variable(s) | Purpose / requirement | Observed configuration |
|---|---|---|
| `SECRET_KEY` | Required by base Django settings; signing/session security | Non-empty in root `.env`; secret withheld |
| `DEBUG` | Django debug mode; must be false in production | Root `.env` is true; development Compose also sets true. Production Compose selects `config.settings_prod` and false. |
| `DEMO_USERS_ENABLED` | Explicit opt-in for the development demo-user seed command | Set to `true` only in the local development `web` Compose service; production does not enable it |
| `ALLOWED_HOSTS` | Host-header allowlist; production settings require a value | Non-empty in root `.env`; value withheld |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` | Required PostgreSQL connection settings | Non-empty in root `.env`; values withheld and DB unverified |
| `DB_PORT` | PostgreSQL port; default `5432` | Present in root `.env` |
| `DB_SSLMODE` | PostgreSQL TLS mode | Present in root `.env`; verify production explicitly requires TLS |
| `POSTGRES_USER`, `POSTGRES_PASSWORD` | PostgreSQL container/bootstrap login | Present in root `.env`; values withheld |
| `DB_CONN_MAX_AGE`, `DB_CONNECT_TIMEOUT`, `USE_PGBOUNCER` | Optional DB pool/connection behavior | Optional; not present in root `.env` |
| `REDIS_URL` | Redis cache/broker connection | Not in root `.env`; development Compose injects a Redis URL |
| `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND` | Celery queue and results | Not in root `.env`; Compose configures both |
| `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` | Production cross-origin/CSRF allowlists | Not in root `.env`; production requires configured CORS origins |
| `JWT_ACCESS_TOKEN_LIFETIME_MINUTES` | Optional JWT access-token lifetime; default 15 minutes | Not in root `.env` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth application credentials | Not present in root `.env` or inspected env templates; source fallback is a placeholder |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL`, `SERVER_EMAIL` | SMTP and sender configuration | Not present in root `.env`; backend example lists them. Registration verification/invitation email TODOs remain. |
| `SENTRY_DSN`, `SENTRY_TRACES_SAMPLE_RATE` | Optional error monitoring | Not present in root `.env`; optional Docker example includes them |
| `REDIS_PASSWORD`, `IMAGE_TAG` | Production deployment options | Optional example variables; not present in root `.env` |
| `VITE_API_BASE_URL`, `VITE_USE_MOCKS`, `VITE_DEBUG_LOGS` | Frontend API base and development flags | Frontend defaults API base to `/api`; no frontend `.env` file/template found |
| `VITE_DJANGO_URL`, `VITE_POLLING`, `VITE_ROOT`, `DJANGO_SOCK` | Vite proxy/dev runtime options | Compose sets `VITE_DJANGO_URL` and `VITE_POLLING`; remaining values are optional config |

In Compose, the PostgreSQL host for the Django container is `postgres`, not `db`; the application container is `web`, not `backend`. The development stack publishes PostgreSQL on `localhost:5432`, Django on `localhost:8000`, and Vite on `localhost:5173`. These ports were down during this audit.

## 8. Authentication, role, and tenant-isolation findings

These are source-level findings, not results from an authenticated live-system test:

1. **No live account or authorization test was possible.** Local Django import failed and the app/database ports were unavailable. The source has tenant-isolation tests for fish list and detail access, plus `QuerysetProtectionMixin` that scopes tenant querysets. This is encouraging but does not prove every APIView or data model is tenant-safe.
2. **Registration verification is incomplete/inconsistent.** The active registration API creates an unverified company and has a TODO for verification email. The new multi-identifier login rejects unverified companies; the legacy frontend login path applies verification differently when no company identifier is supplied.
3. **Password policy mismatch.** Global settings specify 12 characters, but several API registration/change/invite flows accept 8. Align these flows with Django’s validators.
4. **OTP behavior in debug.** Public OTP endpoints disclose whether a phone account exists; with `DEBUG=True`, the send response includes the OTP. Never run the development settings in an exposed environment.
5. **Invitation delivery is unfinished.** The platform invite view has an SMTP TODO and returns an invite token in the response to the privileged caller for development/testing. Keep tokens out of logs and complete a secure invitation-delivery flow before production use.
6. **Public API documentation.** Swagger, ReDoc, and schema views explicitly use `AllowAny`, despite README text saying the docs require authentication. Decide whether this is intended for production.
7. **Production DB TLS default.** `config/settings_prod.py` defaults `DB_SSLMODE` to `disable`; set and validate a TLS mode such as `require` for remote PostgreSQL.
8. **Platform route collision.** Both `saas_admin.urls` and `platform_mgr.urls` are mounted at `/api/platform/`; repeated paths such as `dashboard/`, `tenants/`, `subscriptions/`, `activity-heatmap/`, `billing-history/`, `error-tracking/`, and `backup-status/` can be shadowed by the first include.
9. **Google login is not wired consistently.** The UI redirects to `/api/auth/google/login/`; the inspected backend route is `/api/auth/google/`, and the required OAuth client settings are absent.
10. **Tenant login/registration URL helpers disagree with root routes.** Use the actual `/<slug>/login/` and `/<slug>/register/` patterns until the `Company` URL helpers are reconciled.
11. **No user self-service password-reset workflow was found.** Authenticated change-password and privileged platform reset endpoints exist; password reset by email is not wired.

## 9. Recommended next steps

1. Start Docker Desktop and the intended Compose stack; verify `docker compose ps`.
2. Confirm the application database name/user/host using configuration metadata without printing passwords, then connect to the live PostgreSQL server and repeat the account/table inventory there.
3. Obtain approval before creating a superuser or running any seed command. If approved, use `docker compose exec web python manage.py createsuperuser`.
4. Keep `.env` values in a secret manager or ignored local file; rotate any known/default secrets and never enable debug in exposed environments.
5. Fix password-policy and registration-verification inconsistencies, finish Google/email setup, and resolve duplicate URL mounts before relying on all documented routes.
6. Run the existing auth, permission, and tenant-isolation tests against a disposable test database, then add cross-tenant tests for every tenant-scoped endpoint.
