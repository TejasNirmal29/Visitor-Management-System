-- Single-use, password-issued TOTP login challenges. The client receives only
-- a random opaque ID; this table stores its digest, account binding, purpose,
-- current session version, and bounded expiration.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '2min';

CREATE TABLE IF NOT EXISTS public."TotpLoginChallenges" (
  challenge_hash character(64) PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public."Users"(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose = 'totp_login'),
  session_version bigint NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "TotpLoginChallenges_expiry_idx"
  ON public."TotpLoginChallenges" (expires_at);

-- IF NOT EXISTS protects data from destructive replacement, but it does not
-- prove that an existing same-name object has this migration's definition.
DO $$
DECLARE
  challenge_table oid := to_regclass('public."TotpLoginChallenges"');
  actual_column_count integer;
  actual_constraint_count integer;
  challenge_hash_attnum smallint;
  user_id_attnum smallint;
  purpose_attnum smallint;
  expiry_attnum smallint;
  index_row record;
BEGIN
  IF challenge_table IS NULL OR NOT EXISTS (
    SELECT 1 FROM pg_class WHERE oid = challenge_table AND relkind = 'r'
  ) THEN
    RAISE EXCEPTION 'TotpLoginChallenges must be a regular table in public';
  END IF;

  SELECT count(*) INTO actual_column_count
  FROM pg_attribute
  WHERE attrelid = challenge_table AND attnum > 0 AND NOT attisdropped;
  IF actual_column_count <> 7 OR EXISTS (
    SELECT 1
    FROM (VALUES
      ('challenge_hash', 'character(64)', true, NULL),
      ('user_id', 'uuid', true, NULL),
      ('purpose', 'text', true, NULL),
      ('session_version', 'bigint', true, NULL),
      ('expires_at', 'timestamp with time zone', true, NULL),
      ('consumed_at', 'timestamp with time zone', false, NULL),
      ('created_at', 'timestamp with time zone', true, 'now()')
    ) AS expected(name, data_type, required, default_expression)
    LEFT JOIN pg_attribute a ON a.attrelid = challenge_table AND a.attname = expected.name
      AND a.attnum > 0 AND NOT a.attisdropped
    LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE a.attname IS NULL
      OR format_type(a.atttypid, a.atttypmod) <> expected.data_type
      OR a.attnotnull <> expected.required
      OR COALESCE(pg_get_expr(d.adbin, d.adrelid), '') IS DISTINCT FROM COALESCE(expected.default_expression, '')
  ) THEN
    RAISE EXCEPTION 'TotpLoginChallenges column definitions drifted from migration 010';
  END IF;

  SELECT attnum INTO challenge_hash_attnum FROM pg_attribute
    WHERE attrelid = challenge_table AND attname = 'challenge_hash' AND NOT attisdropped;
  SELECT attnum INTO user_id_attnum FROM pg_attribute
    WHERE attrelid = challenge_table AND attname = 'user_id' AND NOT attisdropped;
  SELECT attnum INTO purpose_attnum FROM pg_attribute
    WHERE attrelid = challenge_table AND attname = 'purpose' AND NOT attisdropped;
  SELECT attnum INTO expiry_attnum FROM pg_attribute
    WHERE attrelid = challenge_table AND attname = 'expires_at' AND NOT attisdropped;

  SELECT count(*) INTO actual_constraint_count
  FROM pg_constraint c WHERE c.conrelid = challenge_table AND c.contype <> 'n';
  IF actual_constraint_count <> 3 OR NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid = challenge_table AND c.conname = 'TotpLoginChallenges_pkey'
      AND c.contype = 'p' AND c.convalidated AND c.conkey = ARRAY[challenge_hash_attnum]::smallint[]
      AND NOT c.condeferrable AND NOT c.condeferred
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid = challenge_table AND c.conname = 'TotpLoginChallenges_user_id_fkey'
      AND c.contype = 'f' AND c.convalidated AND c.confdeltype = 'c'
      AND c.confupdtype = 'a' AND c.confmatchtype = 's'
      AND NOT c.condeferrable AND NOT c.condeferred
      AND c.conkey = ARRAY[user_id_attnum]::smallint[]
      AND c.confrelid = to_regclass('public."Users"')
      AND c.confkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = to_regclass('public."Users"') AND attname = 'id')]::smallint[]
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid = challenge_table AND c.conname = 'TotpLoginChallenges_purpose_check'
      AND c.contype = 'c' AND c.convalidated
      AND NOT c.condeferrable AND NOT c.condeferred AND NOT c.connoinherit
      AND regexp_replace(lower(pg_get_constraintdef(c.oid)), '::text', '', 'g')
          = 'check ((purpose = ''totp_login''))'
  ) THEN
    RAISE EXCEPTION 'TotpLoginChallenges constraints drifted from migration 010';
  END IF;

  SELECT c.oid AS index_oid, i.indisvalid, i.indisready, i.indislive, i.indisunique,
         i.indpred, i.indexprs, i.indnatts, i.indnkeyatts,
         i.indoption[0] AS sort_options, i.indcollation[0] AS collation_oid,
         am.amname, opc.opcname AS opclass_name, c.reloptions,
         a.attname AS indexed_column
  INTO index_row
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_index i ON i.indexrelid = c.oid
  LEFT JOIN pg_am am ON am.oid = c.relam
  LEFT JOIN pg_opclass opc ON opc.oid = i.indclass[0]
  LEFT JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
  WHERE n.nspname = 'public' AND c.relname = 'TotpLoginChallenges_expiry_idx';

  IF index_row.index_oid IS NULL OR index_row.indisvalid IS DISTINCT FROM true
    OR index_row.indisready IS DISTINCT FROM true
    OR index_row.indislive IS DISTINCT FROM true OR index_row.indisunique IS DISTINCT FROM false
    OR index_row.indpred IS NOT NULL OR index_row.indexprs IS NOT NULL
    OR index_row.indnatts <> 1 OR index_row.indnkeyatts <> 1
    OR index_row.amname <> 'btree' OR index_row.opclass_name <> 'timestamptz_ops'
    OR index_row.sort_options <> 0 OR index_row.collation_oid <> 0
    OR index_row.reloptions IS NOT NULL OR index_row.indexed_column <> 'expires_at'
    OR NOT EXISTS (
      SELECT 1 FROM pg_index i WHERE i.indexrelid = index_row.index_oid AND i.indrelid = challenge_table
    ) THEN
    RAISE EXCEPTION 'TotpLoginChallenges_expiry_idx is invalid or has an unexpected definition';
  END IF;

  IF (SELECT pg_get_expr(d.adbin, d.adrelid)
      FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
      WHERE d.adrelid = challenge_table AND a.attname = 'created_at') <> 'now()' THEN
    RAISE EXCEPTION 'TotpLoginChallenges.created_at default drifted from migration 010';
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public."TotpLoginChallenges" TO visitmi_app;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('010-totp-login-challenges-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
