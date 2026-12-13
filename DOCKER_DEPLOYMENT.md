# FisherP Docker deployment and operations

This guide covers the three Compose configurations. Docker Compose is a
single-host deployment mechanism, not a high-availability orchestrator.

## What runs

| Compose file | Intended use | Entry point |
|---|---|---|
| `docker-compose.yml` | Local Docker Desktop development | Vite at `localhost:5173`; Django at `localhost:8000` |
| `docker-compose.staging.yml` | Private/same-host staging | HTTP at `localhost:8080` |
| `docker-compose.prod.yml` | Single Linux host with TLS | Nginx on ports 80/443 |

Production Nginx serves the built React app and proxies Django endpoints.
PostgreSQL and Redis have no published host ports. The migration service runs
database migrations and collects static assets once before web and Celery
services start; web and workers do not run migrations at startup. Celery Beat
must remain a single instance.

## Docker Desktop development

Install Docker Desktop with Compose v2, open PowerShell at the repository root,
then run:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Replace every CHANGE_ME value with a unique random secret before starting.
docker compose up -d --build
docker compose ps
docker compose logs -f web frontend
```

Open `http://localhost:5173` for the React app, `http://localhost:8000` for
Django/API, `http://localhost:8000/django-admin/` for Django admin,
`http://localhost:8000/api/docs/` for API documentation, and
`http://localhost:8000/health/ready/` for dependency readiness. The local
Compose service names are `web`, `postgres`, `redis`, `celery`, and
`celery-beat`; Django connects to PostgreSQL using the internal `postgres`
hostname. Create an application user when needed:

```powershell
docker compose exec web python manage.py createsuperuser
```

Check the local dependencies and Django configuration:

```powershell
docker compose exec postgres pg_isready -U fisherp_admin -d fisherp_db
docker compose exec redis redis-cli ping
docker compose exec web python manage.py check
docker compose exec web python manage.py showmigrations
docker compose logs --tail=100 celery
```

The Compose project uses named volumes. `docker compose down` preserves local
data; `docker compose down --volumes` deletes its database, Redis, media, and
other named volume data. Do not use the latter if you need to keep local data.
Database and Redis ports are bound to localhost only.

## Staging

Create a separate local `.env.staging` file from the template, replace all
secrets and host/origin values, and keep it out of source control:

```powershell
if (-not (Test-Path .env.staging)) { Copy-Item fish-trading-saas/.env.docker.example .env.staging }
# Edit .env.staging; use unique staging secrets and staging domains.
docker compose --env-file .env.staging -f docker-compose.staging.yml config --quiet
docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --build
docker compose --env-file .env.staging -f docker-compose.staging.yml ps
```

Staging is HTTP and binds Nginx to `127.0.0.1:8080`. It is suitable for private
testing only, not direct public traffic or a TLS-terminator deployment without
additional trusted-proxy and secure-cookie configuration.

## Single-host Linux production deployment

Use a maintained Linux host with Docker Engine and Compose v2. The commands
below assume the repository is checked out on the host. Do not use the
development Compose file for production.

### Configure secrets and TLS

1. Copy the production template and edit it. Replace every `CHANGE_ME` value,
   choose an immutable release tag, and use unique high-entropy secrets:

   ```sh
   cp fish-trading-saas/.env.docker.example .env.production
   chmod 600 .env.production
   ```

   Set `IMAGE_TAG` to a release identifier, `ALLOWED_HOSTS` to hostnames only,
   and `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS` to the exact HTTPS
   origins. `REDIS_PASSWORD` should be URL-safe. Do not reuse staging or
   development credentials.

2. Provide the certificate chain and private key at:
   `fish-trading-saas/nginx/ssl/fullchain.pem` and
   `fish-trading-saas/nginx/ssl/privkey.pem`. The key must be readable by the
   Nginx container's non-root user (UID/GID 101 in the pinned Alpine image)
   without being world-readable. For a host with UID/GID 101 available:

   ```sh
   sudo chown root:101 fish-trading-saas/nginx/ssl/privkey.pem
   sudo chmod 640 fish-trading-saas/nginx/ssl/privkey.pem
   sudo chmod 644 fish-trading-saas/nginx/ssl/fullchain.pem
   ```

   Ensure the host directory is traversable by that group. Do not copy private
   keys into the image or commit them.

3. Validate Compose interpolation without printing rendered configuration,
   then deploy:

   ```sh
   docker compose --env-file .env.production -f docker-compose.prod.yml config --quiet
   docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
   docker compose --env-file .env.production -f docker-compose.prod.yml ps
   ```

   Point DNS to the host and permit inbound TCP 80/443 at the host firewall.
   The host's Docker administrator can inspect container environment values;
   use strict host access controls and an external secrets manager where
   required.

4. After confirming the services are healthy, initialize role groups and create
   the first administrator interactively:

   ```sh
   docker compose --env-file .env.production -f docker-compose.prod.yml exec web \
     python manage.py setup_groups_and_permissions
   docker compose --env-file .env.production -f docker-compose.prod.yml exec web \
     python manage.py createsuperuser
   ```

### Release, migrations, and rollback

Before deploying, review the Django migrations and take both database and
media backups. Use a new immutable `IMAGE_TAG` for every release. The Compose
dependency graph runs the one-shot `migrate` service before web, worker, and
beat; a failed migration prevents those services from starting. Check logs:

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml logs --tail=200 migrate
docker compose --env-file .env.production -f docker-compose.prod.yml logs --tail=200 web celery celery-beat nginx
```

For rollback, redeploy the previous image tag only if the database schema
remains backward-compatible. Restoring a database backup is the reliable
rollback for an incompatible or destructive migration; test restoration before
relying on it.

## Logs and routine checks

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml ps
docker compose --env-file .env.production -f docker-compose.prod.yml logs -f web
docker compose --env-file .env.production -f docker-compose.prod.yml logs -f celery
docker compose --env-file .env.production -f docker-compose.prod.yml exec web python manage.py check --deploy
```

The deployment check command may report configuration or application issues
that need resolving before public launch. Monitor free disk and memory. Redis
uses `noeviction`: when it reaches its memory limit, writes fail rather than
discarding queued tasks. Redis is not a permanent source of business data.

## Database and media backup/restore

Backups contain sensitive business data. Store them encrypted with restricted
access, copy them off-host, and periodically test restoration. The commands
below use a local `backups/` directory, which is ignored by Git.

Create backups on the production host:

```sh
mkdir -p backups
chmod 700 backups
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres \
  sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
  > "backups/database-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker compose --env-file .env.production -f docker-compose.prod.yml run --rm --no-deps \
  --entrypoint sh web -c 'tar -C /app/media -czf - .' \
  > "backups/media-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
```

Test a database dump by restoring it to a separate database, not over
production:

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres \
  sh -c 'createdb -U "$POSTGRES_USER" fisherp_restore_test'
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres \
  sh -c 'pg_restore -U "$POSTGRES_USER" -d fisherp_restore_test --no-owner' \
  < backups/database-to-test.dump
```

For a production restore, schedule downtime and take a fresh backup first. Stop
all application writers, then restore the selected database backup and matching
media archive:

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml stop web celery celery-beat
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres \
  sh -c 'pg_restore --clean --if-exists --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  < backups/database-to-restore.dump
docker compose --env-file .env.production -f docker-compose.prod.yml run --rm --no-deps \
  --entrypoint sh web -c 'tar -C /app/media -xzf -' \
  < backups/media-to-restore.tar.gz
docker compose --env-file .env.production -f docker-compose.prod.yml start web celery celery-beat
```

This overwrites matching media files but does not delete extra files absent
from the archive; verify the restored data and reconcile those files as part of
the maintenance plan. A production restore replaces data and can cause
irreversible loss if the wrong archive is selected. Confirm the target,
archives, and downtime with the service owner before running it. Do not remove
Compose volumes as a substitute for restoring data.

## Security checklist and limitations

- Replace all template placeholders; never commit populated environment files,
  TLS keys, or backups.
- Restrict host administration, inbound firewall ports, TLS renewal, and
  backup access. Only ports 80/443 should be public for this stack.
- Apply host-level egress controls appropriate to the deployment; application
  containers need outbound access for configured SMTP and error reporting.
- Keep `DEBUG=False`, explicit `ALLOWED_HOSTS`, and exact HTTPS CORS/CSRF
  origins. Set real SMTP credentials if email delivery is required.
- Nginx intentionally returns 404 for `/media/`: the application stores
  tenant uploads there, but has no protected download flow with object-level
  authorization. Uploads remain on the application volume and in backups;
  implement and test authorized downloads before exposing media.
- Celery tasks can execute more than once after retries or broker redelivery;
  verify business task idempotency before relying on exactly-once effects.
- The Compose stacks are single-host and do not provide automated certificate
  renewal, off-host backups, HA/failover, or a tested disaster-recovery plan.
- Docker CLI/daemon was unavailable while preparing this setup. Compose
  validation, image builds, live health checks, HTTP/TLS routing, migrations,
  and backup/restore remain unverified on an actual Docker host.
