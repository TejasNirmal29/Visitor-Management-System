BEGIN;

ALTER TABLE public."EmployeeAssets"
  ADD COLUMN IF NOT EXISTS status varchar(20) NOT NULL DEFAULT 'assigned';

ALTER TABLE public."EmployeeAssets"
  ADD COLUMN IF NOT EXISTS returned_at timestamptz DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS return_notes text DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'employee_assets_status_check'
      AND conrelid = 'public."EmployeeAssets"'::regclass
  ) THEN
    ALTER TABLE public."EmployeeAssets"
      ADD CONSTRAINT employee_assets_status_check
      CHECK (status IN ('assigned', 'returned'));
  END IF;
END $$;

DROP INDEX IF EXISTS public.employee_assets_org_serial_active_key;

CREATE UNIQUE INDEX IF NOT EXISTS employee_assets_org_serial_assigned_key
  ON public."EmployeeAssets" (organization_id, lower(btrim(serial_no)))
  WHERE is_active AND status = 'assigned';

CREATE INDEX IF NOT EXISTS employee_assets_status_idx
  ON public."EmployeeAssets" (organization_id, status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public."EmployeeAssets" TO visitmi_app;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('044-employee-asset-lifecycle-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
