# FisherP demo login guide

## Verification status

The login flow and seed command were reviewed in source, but the live PostgreSQL database and Docker services were unavailable during this diagnostic. The local `docs/local_demo_credentials.txt` file is absent. Thus the presence, password validity, and login status of any PostgreSQL demo users are **unknown**, and no real credentials can be supplied from this workspace.

## Prepare a local development environment

Start the local Compose stack, then verify its actual service names:

```powershell
docker compose up -d
docker compose ps
docker compose exec web python manage.py check
docker compose exec web python manage.py migrate
```

Only continue against the local development database. The `web` Compose service enables demo seeding; the command also requires `DEBUG=True`.

Create missing demo users and generate their credentials:

```powershell
docker compose exec web python manage.py seed_demo_users
```

The command saves newly generated passwords to `docs/local_demo_credentials.txt` on the host. This file is ignored by Git. It does not print passwords. On Windows, restrict the file's ACL to your user before sharing or backing it up.

Verify role profiles and exercise every account through the API test client:

```powershell
docker compose exec web python manage.py test saas_platform.accounts.tests.test_seed_demo_users
```

Open `http://localhost:5173/login` and enter an account's email **or username** and password. The tenant company field is optional for tenant users in the active login API.

## Resetting demo passwords

Password reset was not performed. After reviewing the affected demo accounts and explicitly approving password rotation, run:

```powershell
docker compose exec web python manage.py seed_demo_users --reset-passwords
```

This rotates all designated demo-account passwords and replaces the recognized local demo credential file. It does not reset unrelated users. Do not run this against a shared or production database.

## Implemented login roles and dashboards

- `platform_operator` (`superadmin`) and `platform_support` (`platformadmin`) are routed by the React login page to `/admin/dashboard`.
- Tenant roles use `/dashboard`.
- The current platform admin route guard accepts only `platform_operator` and `platform_support` (plus its legacy alias). Other platform specialist roles do not have an authorized active dashboard, so the login UI does not store a session for them.
- Supplier, Customer/Buyer, and Delivery Personnel are not login roles in the custom user model. FisherP does not currently have corresponding user dashboards.
- The Super Admin account is the only seeded account with Django superuser privileges; Django admin is `/django-admin/`.

The test suite checks API login, token issuance, role/company association, role-level permissions, an unauthorized write, and cross-company fish isolation. UI navigation and the real running database still need verification after Docker is available.
