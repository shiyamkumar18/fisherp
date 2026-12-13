#!/bin/sh
# =============================================================================
# FisherP – Docker Entrypoint Script
# Runs inside the Django/Gunicorn container on every startup.
# =============================================================================
set -e

# ---------------------------------------------------------------------------
# Wait for PostgreSQL to be ready (if DB_HOST is set)
# ---------------------------------------------------------------------------
if [ -n "${DB_HOST:-}" ]; then
    echo "[entrypoint] Waiting for PostgreSQL..."
    attempts=0
    until pg_isready -h "$DB_HOST" -p "${DB_PORT:-5432}" -U "${DB_USER:-postgres}" -q; do
        attempts=$((attempts + 1))
        if [ "$attempts" -ge 120 ]; then
            echo "[entrypoint] PostgreSQL did not become ready after 120 attempts." >&2
            exit 1
        fi
        echo "[entrypoint] PostgreSQL not ready – retrying in 2 s..."
        sleep 2
    done
    echo "[entrypoint] PostgreSQL is ready."
fi

# ---------------------------------------------------------------------------
# Run migrations and collect static files once in the dedicated migration
# service. The development web service keeps its convenient local startup flow.
# ---------------------------------------------------------------------------
if [ "${APP_ROLE:-web}" = "migrate" ] || {
    [ "${APP_ROLE:-web}" = "web" ] && [ "${DEBUG:-False}" = "True" ];
}; then
    echo "[entrypoint] Running database migrations..."
    python manage.py migrate --noinput

    if [ "${APP_ROLE:-web}" = "migrate" ]; then
        echo "[entrypoint] Collecting static files..."
        python manage.py collectstatic --noinput
    fi
fi

# ---------------------------------------------------------------------------
# Hand off to CMD (Gunicorn, Celery worker, etc.)
# ---------------------------------------------------------------------------
echo "[entrypoint] Starting: $*"
exec "$@"
