#!/bin/bash
# =============================================================================
# FisherP – PostgreSQL Initialization Script
# Executed automatically by the postgres:15 Docker image on first start
# (any *.sh placed in /docker-entrypoint-initdb.d/ is run as the postgres user).
#
# This script creates the application database and user if they do not
# already exist, grants required privileges, and enables extensions.
# All sensitive values are read from environment variables provided by
# Docker Compose / the container runtime.
# =============================================================================
set -euo pipefail

# Environment variables are injected by Docker Compose:
#   POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD  (set on the postgres service)
APP_DB="${DB_NAME:-${POSTGRES_DB:-fisherp_prod}}"
APP_USER="${DB_USER:-${POSTGRES_USER:-fisherp_user}}"
APP_PASS="${DB_PASSWORD:-${POSTGRES_PASSWORD:-}}"

echo "[postgres-init] Initializing database '$APP_DB' for user '$APP_USER'..."

psql -v ON_ERROR_STOP=1 \
     --username "$POSTGRES_USER" \
     --dbname   "$POSTGRES_DB"   \
     -v app_user="$APP_USER"     \
     -v app_pass="$APP_PASS"     \
     -v app_db="$APP_DB"         \
     <<-'EOSQL'

    SELECT format('CREATE ROLE %I WITH LOGIN PASSWORD %L', :'app_user', :'app_pass')
    WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user')
\gexec

    SELECT format('ALTER ROLE %I WITH PASSWORD %L', :'app_user', :'app_pass')
    WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user')
\gexec

    SELECT format('CREATE DATABASE %I OWNER %I', :'app_db', :'app_user')
    WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'app_db')
\gexec

    SELECT format('ALTER DATABASE %I OWNER TO %I', :'app_db', :'app_user')
\gexec

EOSQL

# Connect to the application database to enable extensions
psql -v ON_ERROR_STOP=1 \
     --username "$POSTGRES_USER" \
     --dbname   "$APP_DB"        \
     -v app_user="$APP_USER"     \
     <<-'EOSQL'

    CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
    CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";
    CREATE EXTENSION IF NOT EXISTS "btree_gist";

    ALTER SCHEMA public OWNER TO :"app_user";
    GRANT ALL ON SCHEMA public TO :"app_user";

EOSQL

echo "[postgres-init] Initialization complete."
