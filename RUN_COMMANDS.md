# FisherP – Run the Application

## Local development (Docker Desktop recommended)

```bash
# First create the environment from the repository root in PowerShell:
```

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Edit .env and replace all CHANGE_ME values with unique random secrets.
```

```bash
# Then start the local services:
docker compose up -d --build
docker compose ps
docker compose logs -f web
```

This starts PostgreSQL, Redis, the Django backend, the React/Vite frontend, a
Celery worker, and Celery Beat. The application connects as the non-superuser
`fisherp_admin`; Docker's separate bootstrap account is not used by Django.
Never reuse the local credentials in a deployed environment.

The frontend is at `http://localhost:5173`, the Django API at
`http://localhost:8000`, and PostgreSQL/Redis are bound to localhost only.

Connect to PostgreSQL from `psql` inside its container:

```bash
docker compose exec postgres psql -U fisherp_admin -d fisherp_db
```

Or connect with a local `psql` client at `localhost:5432` using the credentials
in the ignored root `.env`.

```bash
docker compose exec web python manage.py createsuperuser
docker compose logs -f frontend
docker compose down
```

`docker compose down` preserves named volumes. `docker compose down --volumes`
permanently deletes local database, media, and cache data.

---

## Frontend Dev Server (Vite + React, optional outside Docker)

```bash
cd fish-trading-saas/frontend
npm install
npm run dev -- --host 0.0.0.0
```

Vite normally serves the frontend at `http://localhost:5173`.

The Vite dev server proxies API requests to `http://localhost:8000`. When using
the Docker Compose frontend service, do not start a second Vite process.

---

## Staging and production Compose stacks

These are deployment configurations, not extra local-development options. Run
the environment you intend to use:

```bash
# See DOCKER_DEPLOYMENT.md for required env files, TLS setup, and safe commands.
```

Do not launch production without completing the deployment guide's prerequisites
and security checklist.

---

## Running Without Docker (Manual Setup)

### 1. Start PostgreSQL and Redis

Ensure PostgreSQL and Redis are running locally, then start the backend.

```bash
cd fish-trading-saas/backend

# Create the root environment file once from the repository root:
# if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Replace its CHANGE_ME values; Django loads this file automatically.
export DJANGO_SETTINGS_MODULE=config.settings
export REDIS_URL=redis://localhost:6379/0
export CELERY_BROKER_URL=redis://localhost:6379/0
export CELERY_RESULT_BACKEND=redis://localhost:6379/1

# Install Python dependencies
pip install -r requirements.txt

# Run database migrations
python manage.py migrate

# Collect static files
python manage.py collectstatic --noinput

# Create a superuser (first time only)
python manage.py createsuperuser

# Start the Django development server
python manage.py runserver 0.0.0.0:8000
```

### 3. Celery Worker (optional – for background tasks)

```bash
cd /workspaces/fisherp/fish-trading-saas/backend

# Same environment variables as above, then:
celery -A trading.celery:app worker --loglevel=info --concurrency=2
```

### 4. Celery Beat (optional – for periodic tasks)

```bash
cd /workspaces/fisherp/fish-trading-saas/backend

celery -A trading.celery:app beat --loglevel=info
```

### 5. Frontend

```bash
cd /workspaces/fisherp/fish-trading-saas/frontend

npm install
npx vite --host 0.0.0.0 --port 5173
```

---

## Useful Docker Commands

```bash
# Run Django management commands inside the container
docker compose exec web python manage.py createsuperuser
docker compose exec web python manage.py shell
docker compose exec web python manage.py makemigrations
docker compose exec web python manage.py migrate

# Connect to PostgreSQL
docker compose exec postgres psql -U fisherp_admin -d fisherp_db

# Restart a single service
docker compose restart web

# Rebuild and restart a single service
docker compose up -d --build web
```

## Running Django tests safely

The test settings use the separate `TEST_DB_NAME` / `TEST_DB_USER` /
`TEST_DB_PASSWORD` values in the ignored root `.env`. Provision
`test_fisherp_db` for the dedicated test role before running tests; do not use
the application role or the PostgreSQL bootstrap account. The test role does
not need `CREATEDB` because the isolated test database is pre-created.

```powershell
# Run focused authentication regression tests, then the full suite.
.\.venv\Scripts\python.exe -m pytest .\fish-trading-saas\backend\saas_platform\accounts\tests\test_unified_login_view.py --reuse-db
.\.venv\Scripts\python.exe -m pytest .\fish-trading-saas\backend --reuse-db
```

`config.settings_test` refuses to start without the separate test-role
credentials and targets only `TEST_DB_NAME`.

## PostgreSQL Quick Reference (VS Code Terminal)

Run these commands from the project root in the VS Code integrated PowerShell
terminal:

```powershell
# Start PostgreSQL and check its status
docker compose up -d postgres
docker compose ps postgres

# Open an interactive psql session
docker compose exec postgres psql -U fisherp_admin -d fisherp_db

# Run a one-time query without opening an interactive session
docker compose exec -T postgres psql -U fisherp_admin -d fisherp_db -c "SELECT current_database(), current_user, now();"

# Run the read-only diagnostics in fisherp_database_check.sql
Get-Content .\fisherp_database_check.sql -Raw | docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U fisherp_admin -d fisherp_db

# Follow PostgreSQL logs (press Ctrl+C to stop following)
docker compose logs -f postgres
```

Once connected, use these commands at the `psql` prompt:

```text
\conninfo          Show connection details
\l                 List databases
\dt                List tables in the current schema
\d table_name      Describe a table
\q                 Exit psql
```

For the Microsoft PostgreSQL extension in VS Code, add a connection with:

- Open the Command Palette (`Ctrl+Shift+P`) and select **PostgreSQL: Add New Connection**.
- **Host:** `127.0.0.1` (Docker publishes PostgreSQL on IPv4 localhost)
- **Port:** `5432`
- **Database:** `fisherp_db`
- **Username:** `fisherp_admin`
- **Password:** the existing `DB_PASSWORD` value in the ignored root `.env`
- **SSL:** disable for this local Docker connection

Enter the password in the extension's connection dialog; do not save it in
workspace settings or source control. Open `fisherp_database_check.sql` to run
the read-only database diagnostics.

---

## Local Development Credentials

- **Database:** `fisherp_db` / `fisherp_admin` (localhost:5432)
- The password and separate Docker bootstrap password are stored only in the
  ignored root `.env`; do not paste them into documentation or source control.
- **Redis:** localhost:6379
- See `fish-trading-saas/DEMO_CREDENTIALS.md` for app login credentials.
