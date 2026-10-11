-- Strengthen same-tenant references. NOT VALID avoids rewriting historical
-- rows; new writes are checked immediately. Clean legacy constraints are
-- validated without changing data. Violations remain visible for an approved
-- reconciliation instead of being silently repaired.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '2min';

CREATE UNIQUE INDEX IF NOT EXISTS "Users_id_organization_id_key"
  ON public."Users" (id, organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS "Departments_id_organization_id_key"
  ON public."Departments" (id, organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS "Visitors_id_organization_id_key"
  ON public."Visitors" (id, organization_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Employee_user_tenant_fkey' AND conrelid = 'public."Employee"'::regclass) THEN
    ALTER TABLE public."Employee" ADD CONSTRAINT "Employee_user_tenant_fkey"
      FOREIGN KEY (user_id, organization_id)
      REFERENCES public."Users" (id, organization_id) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Employee_department_tenant_fkey' AND conrelid = 'public."Employee"'::regclass) THEN
    ALTER TABLE public."Employee" ADD CONSTRAINT "Employee_department_tenant_fkey"
      FOREIGN KEY (department, organization_id)
      REFERENCES public."Departments" (id, organization_id) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_visitor_tenant_fkey' AND conrelid = 'public."Appointments"'::regclass) THEN
    ALTER TABLE public."Appointments" ADD CONSTRAINT appointments_visitor_tenant_fkey
      FOREIGN KEY (visitor_id, organization_id)
      REFERENCES public."Visitors" (id, organization_id) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public."Employee" e
    LEFT JOIN public."Users" u ON u.id = e.user_id AND u.organization_id = e.organization_id
    WHERE e.user_id IS NOT NULL AND e.organization_id IS NOT NULL AND u.id IS NULL
  ) THEN
    ALTER TABLE public."Employee" VALIDATE CONSTRAINT "Employee_user_tenant_fkey";
  ELSE
    RAISE NOTICE 'Employee_user_tenant_fkey remains NOT VALID; legacy tenant mismatches require approved reconciliation';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public."Employee" e
    LEFT JOIN public."Departments" d ON d.id = e.department AND d.organization_id = e.organization_id
    WHERE e.department IS NOT NULL AND e.organization_id IS NOT NULL AND d.id IS NULL
  ) THEN
    ALTER TABLE public."Employee" VALIDATE CONSTRAINT "Employee_department_tenant_fkey";
  ELSE
    RAISE NOTICE 'Employee_department_tenant_fkey remains NOT VALID; legacy tenant mismatches require approved reconciliation';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public."Appointments" a
    LEFT JOIN public."Visitors" v ON v.id = a.visitor_id AND v.organization_id = a.organization_id
    WHERE a.visitor_id IS NOT NULL AND a.organization_id IS NOT NULL AND v.id IS NULL
  ) THEN
    ALTER TABLE public."Appointments" VALIDATE CONSTRAINT appointments_visitor_tenant_fkey;
  ELSE
    RAISE NOTICE 'appointments_visitor_tenant_fkey remains NOT VALID; legacy tenant mismatches require approved reconciliation';
  END IF;
END $$;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('007-tenant-relationship-constraints-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
