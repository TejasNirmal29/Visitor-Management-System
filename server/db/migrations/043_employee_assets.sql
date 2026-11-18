BEGIN;

CREATE TABLE IF NOT EXISTS public."EmployeeAssets" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid,
  employee_name text NOT NULL,
  employee_email text NOT NULL,
  organization_id uuid NOT NULL REFERENCES public."Organizations"(id) ON DELETE CASCADE,
  asset_type varchar(50) NOT NULL DEFAULT 'laptop',
  serial_no varchar(100) NOT NULL,
  make varchar(100),
  model varchar(100),
  color varchar(50),
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public."Users"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT employee_assets_serial_nonempty CHECK (length(btrim(serial_no)) > 0)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'employee_assets_employee_org_fkey'
      AND conrelid = 'public."EmployeeAssets"'::regclass
  ) THEN
    ALTER TABLE public."EmployeeAssets"
      ADD CONSTRAINT employee_assets_employee_org_fkey
      FOREIGN KEY (employee_id, organization_id)
      REFERENCES public."Employee"(id, organization_id)
      ON DELETE SET NULL (employee_id);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS employee_assets_org_serial_active_key
  ON public."EmployeeAssets" (organization_id, lower(btrim(serial_no)))
  WHERE is_active;
CREATE INDEX IF NOT EXISTS employee_assets_org_employee_idx
  ON public."EmployeeAssets" (organization_id, employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS employee_assets_org_serial_idx
  ON public."EmployeeAssets" (organization_id, lower(serial_no));

GRANT SELECT, INSERT, UPDATE, DELETE ON public."EmployeeAssets" TO visitmi_app;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('043-employee-assets-v1')
ON CONFLICT (id) DO NOTHING;
COMMIT;
