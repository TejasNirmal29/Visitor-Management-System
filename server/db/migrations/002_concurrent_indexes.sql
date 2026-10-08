-- Run with psql in autocommit mode. Never put CONCURRENTLY in a transaction.
\set ON_ERROR_STOP on

-- Only clean up a named index when PostgreSQL marks it invalid (for example,
-- after an interrupted CREATE INDEX CONCURRENTLY). Valid indexes are preserved.
-- If a valid index uses one of these names but has drifted to a different
-- table/key/predicate, stop and require an explicit DBA reconciliation.
DO $$
DECLARE
    existing record;
    expected_table text;
    expected_keys text[];
    expected_predicate text;
    actual_keys text[];
    actual_predicate text;
BEGIN
    FOR existing IN
        SELECT idx.relname, tbl.relname AS table_name, i.indexrelid,
               i.indisunique, i.indnkeyatts, i.indpred, i.indrelid
        FROM pg_index i
        JOIN pg_class idx ON idx.oid = i.indexrelid
        JOIN pg_class tbl ON tbl.oid = i.indrelid
        JOIN pg_namespace ns ON ns.oid = idx.relnamespace
        WHERE ns.nspname = 'public'
          AND idx.relname IN (
            'Appointments_active_walkins_idx',
            'Appointments_pending_review_idx',
            'FileAssets_org_active_bytes_idx',
            'EmailOtp_email_purpose_lookup_idx'
          )
          AND i.indisvalid
    LOOP
        expected_table := CASE existing.relname
            WHEN 'Appointments_active_walkins_idx' THEN 'Appointments'
            WHEN 'Appointments_pending_review_idx' THEN 'Appointments'
            WHEN 'FileAssets_org_active_bytes_idx' THEN 'FileAssets'
            ELSE 'EmailOtp'
        END;
        expected_keys := CASE existing.relname
            WHEN 'Appointments_active_walkins_idx' THEN ARRAY['organization_id', 'check_in']
            WHEN 'Appointments_pending_review_idx' THEN ARRAY['organization_id', 'date_time']
            WHEN 'FileAssets_org_active_bytes_idx' THEN ARRAY['organization_id', 'file_size_bytes']
            ELSE ARRAY['lower(email::text)', 'organization_id', 'purpose', 'expires_at']
        END;
        expected_predicate := CASE existing.relname
            WHEN 'Appointments_active_walkins_idx' THEN 'is_preschedule = false AND check_out IS NULL'
            WHEN 'Appointments_pending_review_idx' THEN 'is_approve = false AND is_rejected = false AND check_out IS NULL'
            WHEN 'FileAssets_org_active_bytes_idx' THEN 'is_deleted = false'
            ELSE NULL
        END;
        SELECT array_agg(regexp_replace(lower(pg_get_indexdef(existing.indexrelid, key_number, true)), '[()[:space:]"]', '', 'g') ORDER BY key_number)
        INTO actual_keys
        FROM generate_series(1, existing.indnkeyatts) key_number;
        actual_predicate := regexp_replace(lower(COALESCE(pg_get_expr(existing.indpred, existing.indrelid), '')), '[()[:space:]"]', '', 'g');

        IF existing.table_name <> expected_table
           OR existing.indisunique
           OR actual_keys IS DISTINCT FROM (
                SELECT array_agg(regexp_replace(lower(key_name), '[()[:space:]"]', '', 'g') ORDER BY position)
                FROM unnest(expected_keys) WITH ORDINALITY AS expected(key_name, position)
           )
           OR actual_predicate IS DISTINCT FROM regexp_replace(lower(COALESCE(expected_predicate, '')), '[()[:space:]"]', '', 'g') THEN
            RAISE EXCEPTION 'Valid index % has drifted from migration 002; it was preserved. Reconcile it manually before retrying.', existing.relname;
        END IF;
    END LOOP;
END $$;

SELECT format('DROP INDEX CONCURRENTLY %I.%I;', ns.nspname, idx.relname)
FROM pg_index i
JOIN pg_class idx ON idx.oid = i.indexrelid
JOIN pg_namespace ns ON ns.oid = idx.relnamespace
WHERE ns.nspname = 'public'
  AND idx.relname IN (
    'Appointments_active_walkins_idx',
    'Appointments_pending_review_idx',
    'FileAssets_org_active_bytes_idx',
    'EmailOtp_email_purpose_lookup_idx'
  )
  AND NOT i.indisvalid
\gexec

CREATE INDEX CONCURRENTLY IF NOT EXISTS "Appointments_active_walkins_idx"
    ON public."Appointments" (organization_id, check_in)
    WHERE is_preschedule = false AND check_out IS NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS "Appointments_pending_review_idx"
    ON public."Appointments" (organization_id, date_time)
    WHERE is_approve = false AND is_rejected = false AND check_out IS NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS "FileAssets_org_active_bytes_idx"
    ON public."FileAssets" (organization_id, file_size_bytes)
    WHERE is_deleted = false;

CREATE INDEX CONCURRENTLY IF NOT EXISTS "EmailOtp_email_purpose_lookup_idx"
    ON public."EmailOtp" (lower(email), organization_id, purpose, expires_at);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('002-concurrent-indexes-v1')
ON CONFLICT (id) DO NOTHING;
