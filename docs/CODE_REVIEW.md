# FisherP — Codebase Review

Date: 2026-11-16
Scope: `fish-trading-saas/backend` (Django 6 + DRF) and `fish-trading-saas/frontend` (React 19 + Vite 8 + Zustand)
Method: source review **plus** execution. Every "verified" claim below was produced by running the code, not inferred.

---

## What was actually run

A throwaway venv was built at `%TEMP%\fisherp-venv` with the exact pins from `requirements.txt`
(Python 3.12.0, Django 6.0.2, DRF 3.16.1, simplejwt 5.5.1, django-cors-headers 4.9.0,
django-filter 26.2, drf-spectacular, django-allauth, dj-rest-auth, celery, psycopg2-binary, psutil).

| Check | Result |
|---|---|
| `python manage.py check` | **System check identified no issues (0 silenced).** |
| `scripts/verify_review_findings.py` (12 assertions against live settings/models) | **all confirmed** |
| `npm install` (portable Node 26.13.1) | exit 0 |
| `npm run build` (Vite 8 / rolldown) | **exit 0, built in 39.41s** |
| `pytest` | not run — needs PostgreSQL; see P1-3 |
| ESLint / `tsc` | not run — neither is installed in the project |

The build emits one real warning worth acting on:

```
(!) Some chunks are larger than 500 kB after minification.
dist/assets/index-CK_SDmqr.js   522.58 kB │ gzip: 126.40 kB
dist/assets/proxy-CMrMZ3GQ.js   121.18 kB │ gzip:  39.32 kB
```

Two notes on the toolchain itself: `frontend/node_modules` as committed was built on Linux and
lacks the win32 native binding (`@rolldown/binding-win32-x64-msvc`), so `vite build` fails until
`npm install` runs; and `node_modules/.bin` has no Windows `.cmd` shims, so `npm run build` cannot
find `vite` — the build only runs as `node node_modules/vite/bin/vite.js build`. `node_modules`
should not be committed.

---

## Summary

The application is substantial and it **builds and boots cleanly**: Django's system check passes, the
Vite production build succeeds, and the routing/auth/subscription/audit structure is real, not
scaffolding. The backend has ~20 test modules across `tests/`, `saas_platform/*/tests/`.

The dominant problem is **duplicated implementations that have drifted apart**, plus a large amount
of unreachable code that hides those duplications from the build. The two most consequential
findings are not stylistic: the database-driven RBAC matrix is never consulted (it raises on every
call and the exception is swallowed), and the platform admin UI links to a route that does not exist.

Findings are ordered **P0** (broken behaviour or security), **P1** (architecture that keeps producing
bugs), **P2** (polish). Anything marked **verified** was confirmed by running code.

---

## P0 — Correctness and security

### P0-1. The live platform admin UI links to `/app/dashboard`, which is not routed

`App.jsx` registers tenant pages under `/dashboard` only. `PlatformAdminLayout.jsx` — which *is*
live, mounted by `adminRoutes` at `/admin` — has:

```jsx
<button onClick={() => navigate('/app/dashboard')}>Exit to App</button>
```

There is no `/app/dashboard` route, so this button falls through to `path="*"` →
`<Navigate to="/404">`. Four other files use the same dead path
(`AuthCallback.jsx`, `EmailLoginForm.jsx`, `PhoneLoginForm.jsx`, `PaymentPage.jsx`,
`Sidebar.jsx`), three of which are themselves unreachable — but the admin one is reachable today.

**Fix:** either add `/app/*` as a route alias for the tenant app, or change the button to `/dashboard`.
Then grep for `/app/` and settle on one prefix.

> Correction to an earlier reading of mine: `/app/dashboard` is *not* only an `AuthCallback`
> concern, and `AuthCallback.jsx` is not reachable at all (see P0-6).

### P0-2. The database-driven RBAC matrix is never consulted — verified

`saas_platform/accounts/permissions/base.py`, `check_module_permission()`:

```python
tenant_role = getattr(user, 'tenant_role', None)
if tenant_role is not None:
    try:
        return RolePermission.objects.filter(
            role=tenant_role,           # FK targets permissions.Role
            ...
        ).exists()
    except Exception:
        pass  # fall through to legacy
```

`User.tenant_role` is a FK to `permissions.TenantRole`; `RolePermission.role` is a FK to
`permissions.Role`. Running the exact expression:

```
ValueError: Cannot query "TenantRole(pk=1)": Must be "Role" instance.
```

The bare `except Exception: pass` swallows it, so **every** call falls through to the hardcoded
`legacy_defaults` dict at the bottom of the function. Verified end-to-end: a user with a
`tenant_role` asking for `("financials", "view")` gets `False` from the legacy table for `trader`,
regardless of what the permission matrix says. Any role customisation made through the matrix UI has
**no effect**, and `viewer` is hardcoded to `action == 'view'`.

**Fix:** `role=tenant_role.role`, and narrow the handler to `except ObjectDoesNotExist:` so genuine
programming errors surface instead of silently degrading.

### P0-3. `PermissionCheckMiddleware` is a default-deny lockout that does not cover the API — verified

Registered globally in `MIDDLEWARE`. Verified positions: `AuthenticationMiddleware` @ 7,
`PermissionCheckMiddleware` @ 8. Four defects:

1. **Wrong action vocabulary (verified).** `Permission.Action` defines
   `['view', 'create', 'edit', 'delete', 'approve', 'export', 'print', 'financial_access',
   'settings_access', 'admin_override']`, but the middleware maps POST/PUT/PATCH all to `"edit"`
   and never emits `"create"`. A role granted only create rights is denied; a role granted only edit
   rights can create.
2. **Default-deny on a naive heuristic.** `module` is the first path segment after `/api/`, so
   `/api/auth/profile/` → `auth` and `/api/subscriptions/my-entitlements/` → `subscriptions`. Neither
   is seeded, so assigning anyone a `tenant_role` 403s the endpoints the SPA needs to boot.
3. **It never fires for the real API.** `process_view` sees `request.user` as `AnonymousUser` for
   JWT traffic, because `CustomJWTAuthentication` runs inside the DRF view. So it silently no-ops
   for the actual API surface and only bites session-authenticated requests.
4. One uncached DB query per API request.

**Fix:** delete it from `MIDDLEWARE`. RBAC already belongs in DRF permission classes, which can see
the authenticated user. If a middleware is truly wanted, whitelist `/api/auth/`,
`/api/subscriptions/`, `/api/notifications/`, `/health/`, map POST → `create`, and cache the lookup.

### P0-4. `settings.py` defines the same settings twice and the second silently wins — verified

Effective values read from the loaded settings module:

```
DEFAULT_THROTTLE_RATES  = {'anon': '100/day', 'user': '1000/day', 'otp': '5/minute',
                           'login': '10/minute', 'impersonate': '2/hour'}
CORS_ALLOWED_ORIGINS    = ['http://localhost:3000', 'http://localhost:8000', 'http://localhost:5173']
CSRF_TRUSTED_ORIGINS    = ['http://localhost:5173', 'http://127.0.0.1:5173']
```

Both come from the *bottom* override block, not the `REST_FRAMEWORK` dict at the top
(`anon: 50/hour`, `user: 500/hour`, `login: 5/min`). So the anonymous budget is **48× looser** than
the value a reader of the main config sees, and login throttling is `10/min`, not `5/min`. Editing
the top block changes nothing. `CORS_ALLOWED_ORIGINS` is likewise assigned twice; the first
assignment is dead code.

**Fix:** one definition of each, in the section it belongs to; delete the trailing override block.

### P0-5. The exception handler turns every bug into a bland, invisible 500

`config/exceptions.py` returns a `Response` for *any* exception, so DRF never re-raises. Consequences:
`django.request` never logs the error at ERROR level, `got_request_exception` handlers (Sentry and
similar) never fire, and real faults stop looking like faults in monitoring. It also injects
`traceback.format_exc()` into the response body whenever `DEBUG` is on.

It also depends on `from exceptions import APIError` resolving to a **root-level** `exceptions.py`
that exists only because `settings.py` does `sys.path.insert(0, BASE_DIR)` (verified: the import
resolves to `backend\exceptions.py`).

**Fix:** `raise` after logging (or re-raise the original), keep only the `APIError` mapping, drop the
in-body traceback, and move `APIError` into a real package such as `core.exceptions`.

### P0-6. Three competing auth stores, one importing a file that does not exist

| Store | Shape | Importers | Reachable from `main.jsx`? |
|---|---|---|---|
| `src/store/authStore.js` | `{ session, user, token, entitlements, impersonation, hydrate, login(session), updateTokens }` | 14 files incl. `App.jsx`, `apiClient.js`, `LoginPage.jsx` | **yes** |
| `src/store/useAuthStore.js` | `{ user, token, role, tenantId, login({user, token}) }` | `auth/pages/AuthCallback.jsx`, `auth/hooks/useAuth.js`, `auth/components/ProtectedRoute.jsx` | **no** |
| `src/hooks/useAuthStore.js` | — **file does not exist** | `components/layout/Sidebar.jsx` (`import useAuthStore from "../../hooks/useAuthStore"`) | no |

`store/useAuthStore.js`'s `login()` writes `localStorage["token"]`, a key nothing else reads
(`authStore` uses `auth_session`). Anything authenticating through it would "succeed" while no usable
session exists.

I traced reachability: `AuthCallback.jsx` and `auth/components/ProtectedRoute.jsx` are imported only
by `src/app/router.jsx` (dead, see P0-7); `auth/hooks/useAuth.js` is imported only by
`EmailLoginForm`/`PhoneLoginForm`, which are imported only by `AuthEntryScreen`, which has **no
importers**. So today this is dead code — but it is a live trap: wiring up either unused router
silently breaks login, because the store it writes to is not the store the app reads.

**Fix:** delete `store/useAuthStore.js`, delete `Sidebar.jsx`'s import of the non-existent
`hooks/useAuthStore`, and keep exactly one store (`store/authStore.js`).

### P0-7. `src/app/router.jsx` is a second router that cannot compile

An entire alternative router exists at `src/app/router.jsx`. Nothing imports it (`main.jsx` imports
`./App`, which defines its own routes inline). If it ever were imported it would fail immediately:

- `import AuthCallback from "@/features/platform/platform/auth/pages/AuthCallback"` — the path has
  `platform/platform` doubled. **Verified:** `features/platform/platform` does not exist; the real
  file is `features/platform/auth/pages/AuthCallback.jsx`.
- Same doubled path for `ProtectedRoute`.
- `<LoginPage />`, `<DashboardPage />`, `<AdminDashboard />` are used but **never imported**.
- `ErrorBoundary` imported as `../components/shared/ErrorBoundary` vs the lowercase
  `@/components/shared/error-boundary` used elsewhere — a case-sensitivity trap that passes on
  Windows and fails on Linux/Docker.

That last point is the general lesson: this codebase builds on Windows and is deployed on Linux, so
case-mismatched imports are invisible locally. `src/app/` should be deleted.

---

## P1 — Architecture that keeps generating bugs

### P1-1. The "multi-tenant" app split is fiction — verified

`SHARED_APPS` / `TENANT_APPS` exist, but neither `django_tenants` nor `tenant_schemas` is installed,
and `INSTALLED_APPS = SHARED_APPS + TENANT_APPS + [...]` is a plain concatenation. `TENANT_APPS`
(printed from live settings) contains `rest_framework`, `rest_framework.authtoken`,
`rest_framework_simplejwt`, `rest_framework_simplejwt.token_blacklist`, `drf_spectacular`,
`corsheaders`, `django_filters` — none of which are tenant-scoped apps.

The names promise schema-per-tenant isolation the code does not provide. **Fix:** rename to
`CORE_APPS` / `DOMAIN_APPS` and add an explicit `THIRD_PARTY_APPS`.

### P1-2. Root-level scripts are importable at runtime — verified

`settings.py` inserts `BASE_DIR` at the front of `sys.path`, so these resolve as top-level modules in
every process, production included (verified via `importlib`):

```
fuzzywuzzy      -> backend\fuzzywuzzy.py      (shadows the PyPI package name)
exceptions      -> backend\exceptions.py      (shadowed by config.exceptions import)
fix_test_runner -> backend\fix_test_runner.py (named in settings.TEST_RUNNER, verified resolvable)
fix_models      -> backend\fix_models.py
check_imports   -> backend\check_imports.py
```

`fix_models.py`, `fix_syntax.py`, `check_imports.py`, `check_imports2.py`, `audit_script.py`,
`audit_fisherman.py`, `qa_login.py`, `qa_runner.py`, `qa_voice.py`, `test_login.py`,
`seed_tickets.py`, `fuzzywuzzy.py` are all throwaway scripts sitting on the import path.
`TEST_RUNNER = 'fix_test_runner.CustomTestRunner'` means the test suite depends on one of them.

**Fix:** delete or move them under `scripts/`, remove the `sys.path.insert`, and give `APIError` a
real home.

### P1-3. `pytest.ini` points at directories that do not exist — verified

```
accounts exists=False   trading exists=False   dashboard exists=False
subscriptions exists=False   companies exists=False   health exists=False   tests exists=True
```

The real locations are `saas_platform/accounts`, `business/trading`, `business/dashboard`,
`saas_platform/subscriptions`, `saas_platform/companies`, `core/health`. So the app-level suites are
skipped by a bare `pytest` — which is almost certainly why several P0 bugs shipped.

**Fix:** correct each `testpaths` entry and add `saas_platform/permissions`.

### P1-4. `settings_test.py` rewrites production config instead of adjusting it

It does `from config.settings import *` and then **replaces `REST_FRAMEWORK` wholesale**, changing
`EXCEPTION_HANDLER` → `rest_framework.views.exception_handler`, `DEFAULT_AUTHENTICATION_CLASSES` →
plain `JWTAuthentication`, and `DEFAULT_THROTTLE_CLASSES` → `[]`. Tests therefore never exercise
`custom_exception_handler` (P0-5), `CustomJWTAuthentication`/impersonation, or throttling (P0-4) —
precisely the three areas found broken. It also indexes `os.environ["DB_USER"]` / `["DB_PASSWORD"]`
without defaults, so an incomplete env raises `KeyError` instead of a clear message.

**Fix:** deep-merge `REST_FRAMEWORK` and override only what tests need.

### P1-5. Zero automated verification on the frontend

- `"test": "echo \"Error: no test specified\" && exit 1"`
- no `eslint` in `devDependencies`, no ESLint config, though `eslint_output.txt` and
  `lint_output.txt` are committed — the config was lost
- no TypeScript or `jsconfig.json` with `checkJs`
- no CI workflow

`npm run build` passes because everything broken is *unreachable* — dead code is tree-shaken and
never type-checked. That is exactly why P0-6 and P0-7 survive.

### P1-6. The API schema and docs are public in production

`config/urls.py` serves `PublicSpectacularAPIView` / `Swagger` / `Redoc` with
`permission_classes = [AllowAny]`, and `SPECTACULAR_SETTINGS['SERVE_PERMISSIONS'] = ['AllowAny']`,
publishing every endpoint, parameter and model field to anonymous callers.

**Fix:** gate on `DEBUG` or `IsAdminUser`.

### P1-7. `urls.py` rewrites its own `urlpatterns` by index

```python
urlpatterns = urlpatterns[:-1] + static("/", document_root=frontend_path) + [urlpatterns[-1]]
```

This assumes the SPA fallback is the last entry — an invariant nothing enforces. Separately,
`path("<str:tenant_slug>/login/")` / `"<str:tenant_slug>/register/"` sit above the catch-all and will
capture single-segment prefixes such as `/static/login/`.

**Fix:** rebuild the list explicitly inside the `if settings.DEBUG:` block; use a slug converter and
reserve known prefixes.

### P1-8. Large dead-code surface

Unreferenced (verified: no importers): `features/platform/auth/pages/AuthCallback.jsx`,
`features/platform/auth/components/ProtectedRoute.jsx`,
`features/platform/auth/hooks/useAuth.js`, `AuthEntryScreen`, `EmailLoginForm`, `PhoneLoginForm`,
`Sidebar.jsx`, `MainLayout.jsx`, `BuyersPage`, `CreateOrderPage`, and the whole `src/app/` directory.
`legacy/`, `legacy_backup/`, `node_modules_moved/` and `frontend/legacy/login.html` add more.

Dead code is not free: it is what makes P0-6 and P0-7 invisible, and it is where the next developer
will add a feature by mistake.

---

## P2 — Polish and consistency

### P2-1. Frontend RBAC is fail-open

```js
const allowedRoles = routeAccess[normalizedPath] ?? ALL_ROLES;
return allowedRoles.includes(role);
```

Any route not in the table is allowed for **every** role — including routes added later.
`/dashboard/support` is missing from `routeAccess`, so it is silently public. Paired with
`protected-route.jsx`:

```js
if (role === "customer") {
  useAuthStore.getState().logout();
  return <Navigate to="/login" replace />;
}
```

…an unrecognised role is treated as a corrupt session and force-logs-out the user. **Fix:** default to
deny (`?? []`), and show a permissions screen instead of logging people out.

### P2-2. Confused auth model: bearer tokens in `localStorage` *and* cookies

`apiClient` uses `withCredentials: true` while also sending `Authorization: Bearer …`, and stores the
session in `localStorage.auth_session` (XSS-readable). Pick one: httpOnly refresh cookie +
in-memory access token, or pure bearer with `withCredentials: false`.

### P2-3. Queued refresh retries never set `_retry`

Only the first request sets `originalRequest._retry = true`; requests resolved from `failedQueue`
re-enter the refresh branch if they 401 again, which can loop. Set `_retry` before enqueuing.

### P2-4. `localStorage` read during render

```js
function DashboardRoot() {
  const isSimple = localStorage.getItem("is_simple_ux") === "true";
  return isSimple ? <HomePortal /> : <DashboardPage />;
}
```

Not reactive, and re-parsed each render. Move it into `uiStore`.

### P2-5. Duplicate `uiStore` / `useUIStore`

`store/uiStore.js` is the real one (has `theme`, `setTheme`, `toggleTheme`, and is what `App.jsx`
imports). `store/useUIStore.js` is unreferenced and ends with
`export { useUiStore as default } from "./useUIStore";` — a circular self re-export. Delete it.

### P2-6. Two `ProtectedRoute` components with different semantics

`components/shared/protected-route.jsx` (role matrix + `authStore`) vs
`features/platform/auth/components/ProtectedRoute.jsx` (decodes the JWT with `atob` on every render,
trusts unverified claims, checks `subscription_active` and redirects to the also-unrouted
`/subscription`). Consolidate into one, backed by `authStore` and `/api/auth/profile/`.

### P2-7. Two router definitions

`App.jsx` builds the route tree inline (including a three-level `.map()` over `adminRoutes`), while
`src/app/router.jsx` defines another one (dead). Route knowledge also lives in
`utils/permissions.js:routeAccess`, which lists paths that do not exist (`/subscription`) and omits
ones that do (`/dashboard/support`). Derive one source of truth.

### P2-8. Build size

`index-*.js` is 522 kB (126 kB gzip) and trips Vite's 500 kB warning. Splitting the admin console
behind its existing lazy boundary would take the biggest bite.

---

## Recommended order of work

1. **`/app/dashboard` (P0-1)** — one-line fix in `PlatformAdminLayout`, then settle on one prefix.
2. **RBAC (P0-2, P0-3)** — fix `role=tenant_role.role`, narrow the `except`, remove the middleware.
   This is the difference between "permissions exist" and "permissions work".
3. **`settings.py` (P0-4)** — delete the duplicate block. Restores the rate limits you thought you had.
4. **Exception handler (P0-5)** — let 500s be 500s so the rest becomes observable.
5. **Delete dead code (P0-6, P0-7, P1-8, P2-5)** — `src/app/`, `store/useAuthStore.js`,
   `store/useUIStore.js`, `Sidebar.jsx`'s broken import. Mechanical, and removes the traps.
6. **Make the tests real (P1-3, P1-4, P1-5)** — fix `pytest.ini`, stop replacing `REST_FRAMEWORK`,
   add ESLint + a login smoke test to CI. This is what prevents regressions of 1–5.
7. **Housekeeping** — root scripts off `sys.path` (P1-2), lock down the schema (P1-6), fix the
   `urls.py` index arithmetic (P1-7).
8. **Then architecture** — honest `APPS` naming (P1-1), single router and single `ProtectedRoute`
   (P2-6, P2-7), fail-closed RBAC (P2-1).

## Reproduce

```bash
# Backend
cd fish-trading-saas/backend
python -m venv .venv && .venv/Scripts/pip install -r requirements.txt -r requirements-dev.txt
python manage.py check                       # "System check identified no issues"
python scripts/verify_review_findings.py     # 12 confirmed, 0 not reproduced

# Frontend
cd fish-trading-saas/frontend
npm install                                  # required on Windows; committed node_modules is Linux-built
npm run build                                # exit 0
```

`scripts/verify_review_findings.py` is kept (not a throwaway) so this review can be re-checked after
each fix — findings that stop reproducing show up in its `NOT REPRO` list.

`pytest` needs a reachable PostgreSQL matching the `DB_*` env vars; `settings_test.py` will raise
`KeyError` on `DB_USER` if they are unset.
