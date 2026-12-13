-- Read-only diagnostics for the FisherP PostgreSQL database.
-- Run from the project root:
-- Get-Content .\fisherp_database_check.sql -Raw | docker compose exec -T postgres psql -X -U fisherp_admin -d fisherp_db

-- Database, role, schema, owner, and server version.
SELECT current_database() AS database_name,
       current_user AS connected_user,
       current_schema() AS current_schema,
       pg_get_userbyid(d.datdba) AS database_owner,
       current_timestamp AS checked_at
FROM pg_database d
WHERE d.datname = current_database();

SELECT version() AS postgres_version;

-- All application tables in the public schema.
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE'
ORDER BY table_name;

-- On-disk size and PostgreSQL's estimated live row count for every public table.
SELECT schemaname,
       relname AS table_name,
       n_live_tup AS estimated_rows,
       pg_size_pretty(pg_total_relation_size(relid)) AS total_size
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(relid) DESC, relname;

-- Exact row counts for the requested FisherP business tables.
SELECT 'accounts_user' AS table_name, count(*) AS exact_rows FROM public.accounts_user
UNION ALL SELECT 'companies_company', count(*) FROM public.companies_company
UNION ALL SELECT 'organization_branch', count(*) FROM public.organization_branch
UNION ALL SELECT 'subscriptions_subscription', count(*) FROM public.subscriptions_subscription
UNION ALL SELECT 'trading_buyer', count(*) FROM public.trading_buyer
UNION ALL SELECT 'trading_supplier', count(*) FROM public.trading_supplier
UNION ALL SELECT 'trading_fish', count(*) FROM public.trading_fish
UNION ALL SELECT 'trading_inventory', count(*) FROM public.trading_inventory
UNION ALL SELECT 'trading_purchasebatch', count(*) FROM public.trading_purchasebatch
UNION ALL SELECT 'trading_sale', count(*) FROM public.trading_sale
UNION ALL SELECT 'trading_payment', count(*) FROM public.trading_payment
UNION ALL SELECT 'trading_stockmovement', count(*) FROM public.trading_stockmovement
UNION ALL SELECT 'trading_journalentry', count(*) FROM public.trading_journalentry
ORDER BY table_name;

-- Columns, primary-key markers, and foreign-key references for those tables.
SELECT c.table_name,
       c.ordinal_position,
       c.column_name,
       c.data_type,
       c.is_nullable,
       c.column_default,
       CASE WHEN pk.column_name IS NOT NULL THEN 'YES' ELSE 'NO' END AS is_primary_key,
       fk.referenced_table,
       fk.referenced_column
FROM information_schema.columns c
LEFT JOIN (
    SELECT ku.table_name, ku.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage ku
      ON ku.constraint_schema = tc.constraint_schema
     AND ku.constraint_name = tc.constraint_name
     AND ku.table_name = tc.table_name
    WHERE tc.table_schema = 'public'
      AND tc.constraint_type = 'PRIMARY KEY'
) pk
  ON pk.table_name = c.table_name
 AND pk.column_name = c.column_name
LEFT JOIN (
    SELECT ku.table_name,
           ku.column_name,
           ccu.table_name AS referenced_table,
           ccu.column_name AS referenced_column
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage ku
      ON ku.constraint_schema = tc.constraint_schema
     AND ku.constraint_name = tc.constraint_name
     AND ku.table_name = tc.table_name
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_schema = tc.constraint_schema
     AND ccu.constraint_name = tc.constraint_name
    WHERE tc.table_schema = 'public'
      AND tc.constraint_type = 'FOREIGN KEY'
) fk
  ON fk.table_name = c.table_name
 AND fk.column_name = c.column_name
WHERE c.table_schema = 'public'
  AND c.table_name IN (
      'trading_buyer', 'trading_supplier', 'trading_fish',
      'trading_inventory', 'trading_purchasebatch', 'trading_sale',
      'trading_payment', 'trading_stockmovement', 'trading_journalentry',
      'accounts_user', 'companies_company', 'organization_branch',
      'subscriptions_subscription'
  )
ORDER BY c.table_name, c.ordinal_position;

-- Foreign-key relationships for all public tables.
SELECT tc.table_name,
       tc.constraint_name,
       kcu.column_name,
       ccu.table_name AS referenced_table,
       ccu.column_name AS referenced_column
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu
  ON kcu.constraint_schema = tc.constraint_schema
 AND kcu.constraint_name = tc.constraint_name
 AND kcu.table_name = tc.table_name
JOIN information_schema.constraint_column_usage ccu
  ON ccu.constraint_schema = tc.constraint_schema
 AND ccu.constraint_name = tc.constraint_name
WHERE tc.table_schema = 'public'
  AND tc.constraint_type = 'FOREIGN KEY'
ORDER BY tc.table_name, tc.constraint_name, kcu.ordinal_position;

-- Constraints on the requested business tables.
SELECT tc.table_name,
       tc.constraint_name,
       tc.constraint_type,
       pg_get_constraintdef(pc.oid) AS definition
FROM information_schema.table_constraints tc
JOIN pg_constraint pc
  ON pc.conname = tc.constraint_name
JOIN pg_class tbl
  ON tbl.oid = pc.conrelid
 AND tbl.relname = tc.table_name
JOIN pg_namespace ns
  ON ns.oid = tbl.relnamespace
 AND ns.nspname = tc.constraint_schema
WHERE tc.table_schema = 'public'
  AND tc.table_name IN (
      'trading_buyer', 'trading_supplier', 'trading_fish',
      'trading_inventory', 'trading_purchasebatch', 'trading_sale',
      'trading_payment', 'trading_stockmovement', 'trading_journalentry',
      'accounts_user', 'companies_company', 'organization_branch',
      'subscriptions_subscription'
  )
ORDER BY tc.table_name, tc.constraint_type, tc.constraint_name;

-- Index definitions for every public table.
SELECT schemaname, tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- Current database connections without exposing submitted SQL text.
SELECT datname,
       usename,
       application_name,
       client_addr,
       state,
       wait_event_type,
       wait_event,
       backend_start
FROM pg_stat_activity
WHERE datname = current_database()
ORDER BY backend_start;

SELECT current_setting('max_connections') AS max_connections;
