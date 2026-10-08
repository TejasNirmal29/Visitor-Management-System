-- Fill tenant IDs for employee rows created/imported by older code paths.
-- Organization ownership comes only from the related Users record.
BEGIN;

UPDATE public."Employee" e
SET organization_id = u.organization_id
FROM public."Users" u
WHERE u.id = e.user_id
  AND e.organization_id IS NULL
  AND u.organization_id IS NOT NULL;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('004-employee-tenant-backfill-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
