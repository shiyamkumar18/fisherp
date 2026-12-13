# FisherP authentication and demo credential diagnostics

**Diagnostic date:** 2026-11-15
**Scope:** Current repository source and runtime availability. No authentication secret, password hash, or token is recorded here.

## Result summary

| Check | Result | Evidence / limitation |
|---|---|---|
| Current local demo credentials file | Missing | `docs/local_demo_credentials.txt` is absent |
| Demo seed execution in this workspace | Not performed | Docker Desktop daemon is unavailable |
| PostgreSQL demo-user inventory | Unknown | The configured database could not be queried; do not infer account counts from the separate SQLite snapshot |
| Real login API verification | Not run | Docker/application services are unavailable |
| Automated Django tests | Not run | Local Python has no Django installation; the development test database is PostgreSQL |
| Frontend build/browser test | Not run | Node.js is unavailable |
| Existing user passwords changed | No | No database is reachable and no reset was run |

## Root causes established from available evidence

1. **No generated credentials are available in this checkout.** The expected ignored credentials file does not exist. The demo seeding command has not run in this environment, so this repository cannot provide a working password list. This does not establish whether an independent PostgreSQL instance has demo accounts.
2. **The requested runtime audit is blocked.** `docker compose ps` and log retrieval cannot connect to the Docker Desktop Linux engine. The configured PostgreSQL database and login API therefore remain uninspected.
3. **The React identifier field rejected usernames.** The active login page used `type="email"` although `UnifiedLoginView` and the configured authentication backend accept usernames as well as case-insensitive email. The field now accepts either identifier as text.
4. **Credential status must be tied to the database hash.** A credentials text file by itself is not proof of working login. The seed command now verifies saved passwords against Django's hash checker on a no-reset rerun; an invalid saved password causes a diagnostic error without printing it.
5. **Not all role labels map to active dashboards.** The model has platform specialist roles beyond those accepted by the current platform dashboard guard. The frontend routes only `platform_operator` and `platform_support` into `/admin/dashboard`; other platform roles are rejected by the login UI rather than granting them platform navigation. Supplier, Customer/Buyer, and Delivery Personnel are not login roles in the model.

## Authentication implementation reviewed

- Custom user: `accounts.User`; role is stored in `User.role`, tenant association is `company`, and the account uses Django's normal password hash APIs.
- Authentication backends include the case-insensitive email-or-username backend and Django's model backend.
- Active React login service posts to `/api/auth/login/` with `{email, password, company_name?}`. The backend accepts its email field as either a case-insensitive username or email identifier.
- The login API verifies the password through Django's authentication backend, checks active/tenant status, and returns JWT access/refresh tokens. The React app stores session state and uses refresh/logout endpoints.
- The API emits a legacy `platform_maintainer` role for Django superusers; the frontend normalizes that value to `platform_operator` for its route guard.
- The tenant queryset layer has existing company-scoped manager behavior. The new focused tests cover a viewer's blocked write and cross-company fish isolation; they are authored but not executed here.

## Code and safety changes in this audit

- The seed command covers all 23 canonical stored role values with 24 accounts (two `tenant_admin` profiles for Owner and Organization Admin). Only `superadmin` is seeded as a superuser.
- It refuses to run unless `DEBUG=True` and the explicit development Compose opt-in is present. It uses a transaction, checks username/email collisions, refuses to demote another matching superuser, uses Django `set_password()`, and never prints password values.
- Existing passwords are preserved by default. `--reset-passwords` rotates only the designated demo accounts, and was not executed.
- The local credential file is ignored by Git; the seed command refuses an unrecognized existing file and validates generated password rows against existing password hashes.
- Network/server errors displayed by the frontend are normalized to a safe connection or temporary-unavailable message rather than an Axios error/stack string.

## Required follow-up for definitive results

When Docker Desktop is running:

1. Confirm `docker compose ps` shows `web` and `postgres` healthy and inspect backend/frontend logs without copying secrets into chat.
2. Run `docker compose exec web python manage.py check` and, on the development database only, the migration command from the demo login guide.
3. Run `docker compose exec web python manage.py test saas_platform.accounts.tests.test_seed_demo_users`.
4. Inspect existing designated demo users through a read-only Django shell or the seed command. Do not copy password hashes or authentication tokens into logs.
5. If users are missing, run the seed command. If existing demo passwords must be rotated, obtain explicit user approval before running `--reset-passwords`.
6. Read the resulting local credential file on the user's machine, then test the React login and dashboards in a browser. Do not paste passwords into public documentation or commit the file.

Until these steps are completed, the PostgreSQL account count, password validity, successful login count, and real dashboard status must all remain **unverified**.
