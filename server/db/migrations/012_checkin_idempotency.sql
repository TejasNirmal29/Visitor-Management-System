-- Store a short-lived idempotency receipt for authenticated receptionist
-- check-ins. Appointment creation/arrival and receipt insertion share one DB
-- transaction; replay keys never cause a second appointment/arrival.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '2min';

CREATE TABLE IF NOT EXISTS public."VisitorCheckInIdempotency" (
  organization_id uuid NOT NULL,
  idempotency_key uuid NOT NULL,
  request_fingerprint character(64) NOT NULL,
  appointment_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  CONSTRAINT visitor_checkin_idempotency_pkey PRIMARY KEY (organization_id, idempotency_key),
  CONSTRAINT visitor_checkin_idempotency_appointment_org_fkey
    FOREIGN KEY (appointment_id, organization_id)
    REFERENCES public."Appointments" (id, organization_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS visitor_checkin_idempotency_expiry_idx
  ON public."VisitorCheckInIdempotency" (expires_at);

-- IF NOT EXISTS preserves a pre-existing object, but does not prove that it
-- has the definition this application expects. Abort transactionally on drift
-- and leave the unexpected object untouched for an operator to review.
DO $migration$
DECLARE
  table_oid oid := to_regclass('public."VisitorCheckInIdempotency"');
  expires_attnum smallint;
  primary_key_ok boolean;
  appointment_fk_ok boolean;
  expiry_index_ok boolean;
  created_at_default text;
  expires_at_default text;
BEGIN
  IF table_oid IS NULL THEN
    RAISE EXCEPTION 'VisitorCheckInIdempotency table was not created';
  END IF;

  IF EXISTS (
    SELECT required.column_name
    FROM (VALUES
      ('organization_id', 'uuid', true),
      ('idempotency_key', 'uuid', true),
      ('request_fingerprint', 'character(64)', true),
      ('appointment_id', 'uuid', false),
      ('created_at', 'timestamp with time zone', true),
      ('expires_at', 'timestamp with time zone', true)
    ) AS required(column_name, type_name, not_null)
    LEFT JOIN pg_attribute a
      ON a.attrelid = table_oid AND a.attname = required.column_name AND a.attnum > 0 AND NOT a.attisdropped
    WHERE a.attnum IS NULL OR format_type(a.atttypid, a.atttypmod) <> required.type_name OR a.attnotnull <> required.not_null
  ) THEN
    RAISE EXCEPTION 'VisitorCheckInIdempotency has missing or mismatched required columns';
  END IF;

  SELECT pg_get_expr(d.adbin, d.adrelid) INTO created_at_default
  FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
  WHERE d.adrelid = table_oid AND a.attname = 'created_at';
  SELECT pg_get_expr(d.adbin, d.adrelid) INTO expires_at_default
  FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
  WHERE d.adrelid = table_oid AND a.attname = 'expires_at';
  IF created_at_default <> 'now()' THEN
    RAISE EXCEPTION 'VisitorCheckInIdempotency created_at default does not match';
  END IF;
  IF expires_at_default IS NULL OR expires_at_default NOT LIKE '%now() + ''24:00:00''::interval%' THEN
    RAISE EXCEPTION 'VisitorCheckInIdempotency expires_at default must be 24 hours after creation';
  END IF;

  SELECT attnum INTO expires_attnum
  FROM pg_attribute
  WHERE attrelid = table_oid AND attname = 'expires_at' AND attnum > 0 AND NOT attisdropped;

  SELECT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid = table_oid AND c.contype = 'p'
      AND c.conkey = ARRAY[
        (SELECT attnum FROM pg_attribute WHERE attrelid = table_oid AND attname = 'organization_id' AND NOT attisdropped),
        (SELECT attnum FROM pg_attribute WHERE attrelid = table_oid AND attname = 'idempotency_key' AND NOT attisdropped)
      ]::smallint[]
  ) INTO primary_key_ok;
  IF NOT primary_key_ok THEN
    RAISE EXCEPTION 'VisitorCheckInIdempotency primary key definition does not match';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid = table_oid AND c.contype = 'f'
      AND c.confrelid = 'public."Appointments"'::regclass
      AND c.conkey = ARRAY[
        (SELECT attnum FROM pg_attribute WHERE attrelid = table_oid AND attname = 'appointment_id' AND NOT attisdropped),
        (SELECT attnum FROM pg_attribute WHERE attrelid = table_oid AND attname = 'organization_id' AND NOT attisdropped)
      ]::smallint[]
      AND c.confkey = ARRAY[
        (SELECT attnum FROM pg_attribute WHERE attrelid = c.confrelid AND attname = 'id' AND NOT attisdropped),
        (SELECT attnum FROM pg_attribute WHERE attrelid = c.confrelid AND attname = 'organization_id' AND NOT attisdropped)
      ]::smallint[]
      AND c.confdeltype = 'c'
  ) INTO appointment_fk_ok;
  IF NOT appointment_fk_ok THEN
    RAISE EXCEPTION 'VisitorCheckInIdempotency appointment foreign key definition does not match';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_index i
    JOIN pg_class index_class ON index_class.oid = i.indexrelid
    WHERE i.indrelid = table_oid AND index_class.relname = 'visitor_checkin_idempotency_expiry_idx'
      AND i.indisvalid AND i.indislive AND NOT i.indisunique
      AND i.indnkeyatts = 1 AND i.indnatts = 1
      AND i.indkey[0] = expires_attnum
      AND i.indexprs IS NULL AND i.indpred IS NULL
  ) INTO expiry_index_ok;
  IF NOT expiry_index_ok THEN
    RAISE EXCEPTION 'visitor_checkin_idempotency_expiry_idx has an invalid or mismatched definition';
  END IF;
END
$migration$;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public."VisitorCheckInIdempotency" TO visitmi_app;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('012-checkin-idempotency-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
