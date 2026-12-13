\getenv db_password DB_PASSWORD

SELECT EXISTS (
    SELECT 1 FROM pg_database WHERE datname = :'db_name'
) AS db_exists \gset
SELECT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = :'db_user'
) AS role_exists \gset

\if :db_exists
    \if :role_exists
        \echo 'Database and role already exist; leaving them unchanged.'
        \quit
    \endif
    \echo 'Database exists without the requested role; refusing to modify it.'
    \quit 3
\endif

\if :role_exists
    \echo 'Role exists without the requested database; refusing to modify it.'
    \quit 3
\endif

SELECT format(
    'CREATE ROLE %I LOGIN PASSWORD %L',
    :'db_user',
    :'db_password'
) \gexec

SELECT format(
    'CREATE DATABASE %I OWNER %I ENCODING %L TEMPLATE template0',
    :'db_name',
    :'db_user',
    'UTF8'
) \gexec

SELECT format('GRANT CONNECT, TEMPORARY ON DATABASE %I TO %I', :'db_name', :'db_user')
\gexec

\connect :db_name
GRANT USAGE, CREATE ON SCHEMA public TO :"db_user";
