-- Separate employee fleet records from visitor appointment vehicle details.
-- Safe to rerun; vehicles belong to one tenant and an employee in that tenant.
BEGIN;

CREATE TABLE IF NOT EXISTS public."EmployeeVehicles" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid,
  employee_name text NOT NULL,
  employee_email text NOT NULL,
  organization_id uuid NOT NULL REFERENCES public."Organizations"(id) ON DELETE CASCADE,
  vehicle_type varchar(50) NOT NULL DEFAULT 'car',
  vehicle_number varchar(64) NOT NULL,
  make varchar(100),
  model varchar(100),
  color varchar(50),
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public."Users"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT employee_vehicles_number_nonempty CHECK (length(btrim(vehicle_number)) > 0)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'employee_vehicles_employee_org_fkey'
      AND conrelid = 'public."EmployeeVehicles"'::regclass
  ) THEN
    ALTER TABLE public."EmployeeVehicles"
      ADD CONSTRAINT employee_vehicles_employee_org_fkey
      FOREIGN KEY (employee_id, organization_id)
      REFERENCES public."Employee"(id, organization_id)
      ON DELETE SET NULL (employee_id);
  END IF;
END $$;

-- Keep a minimal owner snapshot so fleet history survives employee removal.
ALTER TABLE public."EmployeeVehicles" ADD COLUMN IF NOT EXISTS employee_name text;
ALTER TABLE public."EmployeeVehicles" ADD COLUMN IF NOT EXISTS employee_email text;

CREATE UNIQUE INDEX IF NOT EXISTS employee_vehicles_org_number_active_key
  ON public."EmployeeVehicles" (organization_id, lower(btrim(vehicle_number)))
  WHERE is_active;
CREATE INDEX IF NOT EXISTS employee_vehicles_org_employee_idx
  ON public."EmployeeVehicles" (organization_id, employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS employee_vehicles_org_number_idx
  ON public."EmployeeVehicles" (organization_id, lower(vehicle_number));

GRANT SELECT, INSERT, UPDATE, DELETE ON public."EmployeeVehicles" TO visitmi_app;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('003-employee-vehicles-v1')
ON CONFLICT (id) DO NOTHING;
COMMIT;
