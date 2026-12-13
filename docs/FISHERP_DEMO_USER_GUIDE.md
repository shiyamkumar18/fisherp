# FisherP development demo users

This guide covers the development-only `seed_demo_users` command. It is not a production provisioning workflow.

## Current execution status

The Docker Desktop engine was unavailable during implementation. No database accounts were created, no existing passwords were changed, no login was exercised against the running application, and `docs/local_demo_credentials.txt` has not been generated. These docs describe the implemented command and tests, not a successful live seed.

## What the command creates

The account model supports 23 persisted canonical role values. The legacy `sales_staff` choice is normalized to `trader`, so it is not seeded as a separate role. The command creates one user for each canonical role and a second `tenant_admin` user to represent the Business Owner and Organization Admin concepts: 24 accounts total.

Supplier, Customer/Buyer, and Delivery Personnel are not `User.role` values in this project. They are not created as login accounts. Business Owner and Organization Admin are both `tenant_admin`; FisherP does not distinguish their permissions.

All tenant users belong to the verified development company `FisherP Demo Seafood Trading` (`fisherp-demo`). Platform users are not attached to a company. Among the seeded demo accounts, only `superadmin` has `is_superuser=True`. Platform-specific role accounts remain subject to the existing platform/API and frontend authorization rules; the seed command does not grant them additional access.

| Username | Actual role | Account scope |
|---|---|---|
| `superadmin` | `platform_operator` | Platform; sole Django superuser |
| `platformadmin` | `platform_support` | Platform support; not a superuser |
| `platform_devops_demo` | `platform_devops` | Platform |
| `platform_finance_demo` | `platform_finance` | Platform |
| `platform_billing_demo` | `platform_billing` | Platform |
| `platform_support_manager_demo` | `platform_support_manager` | Platform |
| `platform_customer_success_demo` | `platform_customer_success` | Platform |
| `platform_sales_manager_demo` | `platform_sales_manager` | Platform |
| `platform_onboarding_demo` | `platform_onboarding` | Platform |
| `platform_support_l2_demo` | `platform_support_l2` | Platform |
| `platform_support_l1_demo` | `platform_support_l1` | Platform |
| `owner_demo` | `tenant_admin` | Demo company |
| `orgadmin_demo` | `tenant_admin` | Demo company; same permissions as `owner_demo` |
| `accountant_demo` | `accountant` | Demo company |
| `finance_manager_demo` | `finance_manager` | Demo company |
| `purchase_demo` | `purchase_manager` | Demo company |
| `inventory_demo` | `inventory_manager` | Demo company |
| `auction_manager_demo` | `auction_manager` | Demo company |
| `manager_demo` | `branch_manager` | Demo company |
| `supervisor_demo` | `supervisor` | Demo company |
| `sales_demo` | `trader` | Demo company |
| `store_demo` | `store` | Demo company |
| `staff_demo` | `staff` | Demo company |
| `viewer_demo` | `viewer` | Demo company |

Emails use `@demo.fisherp.invalid`, a reserved non-deliverable domain. Each newly created account gets a separately generated random password. The command hashes passwords with Django's `set_password()` and never prints password values.

## Development setup and commands

Start the development Compose stack and check the actual service names:

```powershell
docker compose up -d
docker compose ps
docker compose exec web python manage.py check
docker compose exec web python manage.py migrate
```

Only run these commands against the local development Compose database. Do not point the command at a production or shared database. The `web` service explicitly enables `DEMO_USERS_ENABLED=true`; the command also requires `DEBUG=True`, so it refuses to run in production settings or without the development opt-in.

Create the accounts and local credentials file:

```powershell
docker compose exec web python manage.py seed_demo_users
```

The command uses a database transaction, preserves unrelated records, refuses username/email collisions, and is safe to rerun. It writes generated credentials to the ignored file `docs/local_demo_credentials.txt`, mounted into the container at `/workspace/docs/local_demo_credentials.txt`. The file is not tracked by Git. On Windows, review the file's NTFS Security permissions and restrict them to your account.

Run the focused automated tests:

```powershell
docker compose exec web python manage.py test saas_platform.accounts.tests.test_seed_demo_users
```

The tests cover account creation, individual passwords, active flags, roles and tenant linkage, successful login against the active `/api/auth/login/` endpoint, role permissions, an unauthorized write, and cross-tenant fish isolation.

## Existing accounts, reruns, and password resets

- On the first run, an existing matching demo identity is not given a new password. Its credential-file row explicitly says its password was not reset.
- If the credentials file already exists and all demo accounts match, rerunning is a no-op; the file and all passwords remain unchanged.
- A non-demo file at the requested path is never overwritten.
- To intentionally reset only the recognized demo accounts, first review the accounts and obtain explicit approval, then run:

  ```powershell
  docker compose exec web python manage.py seed_demo_users --reset-passwords
  ```

  This flag rotates passwords and replaces the recognized local demo credential file. The command still refuses to replace an unrecognized file or modify an identity whose username/email do not match the demo naming scheme. Do not execute it against a shared or production database.
- If the credentials file is lost, the command cannot recover existing passwords. Use Django's interactive `changepassword` for an individual account or the explicit demo reset flags above; it never attempts to reverse password hashes.

## Login and dashboard limitations

Open the frontend at `http://localhost:5173/login` (or the configured local frontend host). The active React login form uses `/api/auth/login/`.

- `platform_operator` and `platform_support` are routed to the existing platform UI at `/admin/dashboard`.
- Tenant roles use the existing `/dashboard` UI and its route guard.
- Other platform specialist roles have no authorized frontend dashboard in the active router/guard. The login API accepts their valid credentials, but the login page displays that no frontend dashboard is assigned and does not persist the session. No access has been added for them.
- `django-admin/` is the standard Django admin path. Only the `superadmin` demo account has Django superuser privileges.

The account-seeding tests verify backend login and the API's role-based redirect metadata. They do not claim that every role has a working frontend dashboard. Supplier, Customer, and Delivery Personnel login flows are not implemented because no corresponding login roles exist in the current model.
