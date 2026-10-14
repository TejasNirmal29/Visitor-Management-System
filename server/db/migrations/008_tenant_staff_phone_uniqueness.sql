-- Enforce staff phone uniqueness per organization without preventing the same
-- phone from being used by visitors or in a different tenant. Existing
-- duplicates are preserved and cause an explicit preflight failure.
BEGIN;

DO $$
DECLARE
  duplicate_groups bigint;
BEGIN
  SELECT count(*) INTO duplicate_groups
  FROM (
    SELECT organization_id, phone
    FROM public."Users"
    WHERE organization_id IS NOT NULL
      AND phone IS NOT NULL
      AND role IN ('admin', 'employee', 'user', 'receptionist')
    GROUP BY organization_id, phone
    HAVING count(*) > 1
  ) duplicates;

  IF duplicate_groups > 0 THEN
    RAISE EXCEPTION 'Cannot enforce organization staff phone uniqueness: % duplicate group(s) need review', duplicate_groups
      USING HINT = 'Review duplicate staff phones by organization, reconcile them explicitly, then rerun this migration.';
  END IF;
END $$;

-- A previous interrupted CREATE INDEX CONCURRENTLY may leave an invalid
-- relation. Remove only that unusable index; never replace a valid index
-- automatically. Valid definitions are compared against the expected table,
-- keys and normalized PostgreSQL predicate before this migration proceeds.
DO $$
DECLARE
  existing record;
  actual_keys text[];
  actual_predicate text;
  expected_predicate constant text :=
    'organization_idisnotnullandphoneisnotnullandrole=anyarray[''admin'',''employee'',''user'',''receptionist'']';
BEGIN
  SELECT c.relkind, i.indexrelid, i.indrelid, i.indisunique, i.indisvalid,
         i.indisready, i.indislive, i.indnkeyatts, i.indnatts,
         i.indexprs, i.indpred
  INTO existing
  FROM pg_class c
  JOIN pg_namespace ns ON ns.oid = c.relnamespace
  LEFT JOIN pg_index i ON i.indexrelid = c.oid
  WHERE ns.nspname = 'public'
    AND c.relname = 'Users_org_staff_phone_key';

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF existing.relkind <> 'i' OR existing.indexrelid IS NULL THEN
    RAISE EXCEPTION 'public.Users_org_staff_phone_key exists but is not an ordinary index; it was preserved';
  END IF;

  IF NOT existing.indisvalid OR NOT existing.indisready OR NOT existing.indislive THEN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conindid = existing.indexrelid) THEN
      RAISE EXCEPTION 'Invalid Users_org_staff_phone_key is attached to a constraint; manual reconciliation is required';
    END IF;
    EXECUTE 'DROP INDEX public."Users_org_staff_phone_key"';
    RETURN;
  END IF;

  SELECT array_agg(
           regexp_replace(lower(pg_get_indexdef(existing.indexrelid, key_number, true)), '[()[:space:]"'']', '', 'g')
           ORDER BY key_number
         )
  INTO actual_keys
  FROM generate_series(1, existing.indnkeyatts) AS key_number;

  actual_predicate := regexp_replace(
    lower(pg_get_expr(existing.indpred, existing.indrelid)),
    -- pg_get_expr renders enum literals with an explicit ::role_types cast.
    -- That cast is catalog formatting, not a different uniqueness predicate.
    '[()[:space:]]|::(character varying|varchar|text|role_types|public[.]role_types)',
    '',
    'g'
  );

  IF existing.indrelid <> 'public."Users"'::regclass
     OR NOT existing.indisunique
     OR existing.indnkeyatts <> 2
     OR existing.indnatts <> 2
     OR existing.indexprs IS NOT NULL
     OR actual_keys IS DISTINCT FROM ARRAY['organization_id', 'phone']::text[]
     OR actual_predicate IS DISTINCT FROM expected_predicate THEN
    RAISE EXCEPTION 'Valid public.Users_org_staff_phone_key has drifted from migration 008; it was preserved. Reconcile it manually before retrying.'
      USING DETAIL = format(
        'table_oid=%s expected_table_oid=%s unique=%s key_count=%s total_attributes=%s keys=%s predicate=%s expected_predicate=%s',
        existing.indrelid, 'public."Users"'::regclass, existing.indisunique,
        existing.indnkeyatts, existing.indnatts, actual_keys, actual_predicate,
        expected_predicate
      );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "Users_org_staff_phone_key"
  ON public."Users" (organization_id, phone)
  WHERE organization_id IS NOT NULL
    AND phone IS NOT NULL
    AND role IN ('admin', 'employee', 'user', 'receptionist');

INSERT INTO public."SchemaMigrations" (id)
VALUES ('008-tenant-staff-phone-uniqueness-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
