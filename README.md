# fisherp

Fish Trading Management SaaS

Last Updated: 2026-03-27

## Product Overview

Fish Trading Management SaaS is a subscription-based platform for fish mediators and tenant teams to manage:

- Purchase intake (boat, auction, bucket)
- 37 KG package standardization
- Sales and pending collections
- Expense-aware profit calculation
- Tenant-level analytics and role-based access

The core product principle is accurate profitability by including operational expenses in batch cost.

## Architecture Summary

High-level runtime flow:

1. Frontend pages and assets
2. Django + Django REST Framework APIs
3. PostgreSQL relational database for built-in development and production
4. Redis + Celery for async/background jobs

Current architecture characteristics:

- Single PostgreSQL database
- Company-based data isolation
- Subscription enforcement middleware
- Role-based permissions and group mapping

## Tech Stack

- Backend: Django 6, Django REST Framework, SimpleJWT, django-filter
- API docs: drf-spectacular (Swagger and ReDoc)
- Async: Celery with Redis broker/result backend
- Frontend: React/Vite app plus Django templates and static files
- Database: PostgreSQL

## Repository Layout

```text
fish-trading-saas/
  backend/
    accounts/        # Authentication, RBAC, tenant user operations
    trading/         # Purchase, sales, inventory, tasks
    dashboard/       # Analytics endpoints/admin dashboards
    subscriptions/   # Plans, billing, subscription enforcement
    companies/       # Tenant company/domain entities
    config/          # Django settings, URL routing, ASGI/WSGI
    health/          # Liveness/readiness checks
  frontend/          # React/Vite frontend application
```

## Docker Compose setups

There are three Compose configurations, each for a distinct environment:

| File | Purpose | Start command |
|---|---|---|
| `docker-compose.yml` | Local development with PostgreSQL, Redis, Django runserver, and Celery | `docker compose up -d --build` |
| `docker-compose.staging.yml` | Staging with Gunicorn and Nginx | `docker compose -f docker-compose.staging.yml up -d --build` |
| `docker-compose.prod.yml` | Single-host production stack with Gunicorn, Nginx/TLS, PostgreSQL, Redis, and PgBouncer | See deployment guide |

Use the development file for Docker Desktop on a workstation. Staging and
production require environment-specific configuration; production also requires
TLS certificates. See [DOCKER_DEPLOYMENT.md](./DOCKER_DEPLOYMENT.md) for
PowerShell, Linux deployment, operations, backup, and restore instructions.

### Start frontend, backend, and PostgreSQL with Docker

From the repository root:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Edit .env and replace every CHANGE_ME value with a unique random secret.
```

```bash
docker compose up -d --build
docker compose ps
```

Open the React app at `http://localhost:5173`, Django/API at
`http://localhost:8000`, Django admin at `http://localhost:8000/django-admin/`,
and API docs at `http://localhost:8000/api/docs/`. Inside Docker, Django
connects to PostgreSQL using the `postgres` service name; from Windows,
PostgreSQL is available at `localhost:5432`. Open a SQL prompt inside its
container:

```bash
docker compose exec postgres psql -U fisherp_admin -d fisherp_db
```

Stop the stack with `docker compose down`. This preserves database data in its
named volume.

## Prerequisites

- Docker Desktop with Compose v2 (recommended)
- For manual setup: Python 3.12 and PostgreSQL; Redis is required for Celery
- `pip` and virtual environment tooling

## Quick Start

From repository root:

```bash
cd fish-trading-saas/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create the root `.env` from the checked-in template and replace every
`CHANGE_ME` value with a unique secret. The root `.env` is ignored by Git and
is read by both Django and Docker Compose:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Initialize RBAC and data:

```bash
python manage.py migrate
python manage.py setup_groups_and_permissions
python manage.py create_default_users
```

Start required services:

```bash
redis-server
```

In a new terminal (same virtualenv):

```bash
cd fish-trading-saas/backend
source .venv/bin/activate
celery -A trading.celery:app worker --loglevel=info
```

In another terminal (same virtualenv):

```bash
cd fish-trading-saas/backend
source .venv/bin/activate
celery -A trading.celery:app beat --loglevel=info
```

Run backend:

```bash
cd fish-trading-saas/backend
source .venv/bin/activate
python manage.py runserver 0.0.0.0:8000
```

## Frontend Access

The React/Vite frontend lives in `fish-trading-saas/frontend`.

- Docker Desktop development frontend: `http://localhost:5173`
- Development Django/API: `http://localhost:8000`
- Staging frontend: `http://localhost:8080` (local HTTP only)
- Production frontend and API: served through Nginx on ports 80/443

Production and staging build the React app into Nginx; local Docker development
runs Vite with hot reload. A Node build is required for production images.

## Database

FisherP requires PostgreSQL for development and production. Configure
`DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, and `DB_SSLMODE` in
the root `.env`; keep production credentials in a separate deployment secret
store or environment-specific file.

Run `python manage.py migrate` to initialize the schema after PostgreSQL is
available.

The repository includes Docker Compose stacks that wire the backend to
PostgreSQL for local development and single-host deployment.

## Authentication, RBAC, and Seed Users

Role groups are created by:

```bash
python manage.py setup_groups_and_permissions
```

Default users are created by:

```bash
python manage.py create_default_users
```

Default local credentials are printed by the command output (for example tenant admin, accountant, trader, and store users). Rotate all defaults outside local development.

## API Documentation

- Swagger UI: `http://localhost:8000/api/docs/`
- ReDoc: `http://localhost:8000/api/redoc/`
- OpenAPI schema: `http://localhost:8000/api/schema/`

Primary auth endpoint:

- `POST /api/auth/login/`

Note: API documentation endpoints are configured with authenticated access permissions.

## Health Endpoints

- Liveness: `GET /health/` or `GET /health/live/`
- Readiness: `GET /health/ready/`

Readiness checks include database, Redis, Celery ping, and cache access.

## Testing

Run all tests:

```bash
cd fish-trading-saas/backend
source .venv/bin/activate
python manage.py test
```

## Core Business Logic Snapshot

### Purchase Flow

System computes:

- `total_weight = number_of_packages * 37`
- `fish_cost = total_weight * price_per_kg`
- `total_expense = fish_cost + labour + ice + transport + commission + other`
- `actual_cost_per_kg = total_expense / total_weight`
- `pending_amount = total_expense - amount_paid`

Packages are auto-generated from purchase count.

### Sale Flow

System computes:

- `total_sale_amount = 37 * selling_price_per_kg`
- `profit = (selling_price_per_kg - actual_cost_per_kg) * 37`
- `pending_amount = total_sale_amount - amount_received`

Sold package state is updated after transaction completion.

## Deployment Notes

The Compose files provide deployment building blocks, not a fully managed or
high-availability platform. Review [DOCKER_DEPLOYMENT.md](./DOCKER_DEPLOYMENT.md)
before deploying. In particular, Nginx blocks `/media/` with a 404 because
uploaded tenant files do not yet have a protected download flow with
object-level authorization. Implement and test authorized downloads before
exposing those files.

## Roadmap (High-Level)

- Expand analytics and report exports
- Harden subscription billing workflows
- Continue performance and caching optimization
- Evolve frontend UX and PWA behavior