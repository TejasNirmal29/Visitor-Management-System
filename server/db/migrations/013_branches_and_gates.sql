-- Add organization branches, gates, and branch-scoped staff assignments.
-- Existing appointments are retained and backfilled to each organization's Main Branch.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public."Branches" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public."Organizations"(id) ON DELETE RESTRICT,
  name varchar(160) NOT NULL,
  address text,
  city varchar(100),
  state varchar(100),
  country varchar(100),
  pincode varchar(20),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT branches_id_organization_unique UNIQUE (id, organization_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS branches_org_name_lower_key
  ON public."Branches" (organization_id, lower(btrim(name)));
CREATE INDEX IF NOT EXISTS branches_org_active_idx
  ON public."Branches" (organization_id, is_active, lower(name));

CREATE TABLE IF NOT EXISTS public."Gates" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  name varchar(120) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gates_branch_organization_fkey
    FOREIGN KEY (branch_id, organization_id)
    REFERENCES public."Branches" (id, organization_id) ON DELETE RESTRICT,
  CONSTRAINT gates_id_organization_branch_unique UNIQUE (id, organization_id, branch_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS gates_branch_name_lower_key
  ON public."Gates" (branch_id, lower(btrim(name)));
CREATE INDEX IF NOT EXISTS gates_org_branch_active_idx
  ON public."Gates" (organization_id, branch_id, is_active, lower(name));

CREATE TABLE IF NOT EXISTS public."BranchMemberships" (
  user_id uuid NOT NULL REFERENCES public."Users"(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  access_role varchar(32) NOT NULL CHECK (access_role IN ('branch_admin', 'staff')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, branch_id),
  CONSTRAINT branch_memberships_branch_organization_fkey
    FOREIGN KEY (branch_id, organization_id)
    REFERENCES public."Branches" (id, organization_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS branch_memberships_branch_role_idx
  ON public."BranchMemberships" (organization_id, branch_id, access_role);

CREATE TABLE IF NOT EXISTS public."GateAssignments" (
  user_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  gate_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, gate_id),
  CONSTRAINT gate_assignments_membership_fkey
    FOREIGN KEY (user_id, branch_id)
    REFERENCES public."BranchMemberships" (user_id, branch_id) ON DELETE CASCADE,
  CONSTRAINT gate_assignments_gate_fkey
    FOREIGN KEY (gate_id, organization_id, branch_id)
    REFERENCES public."Gates" (id, organization_id, branch_id) ON DELETE RESTRICT
);

ALTER TABLE public."Appointments"
  ADD COLUMN IF NOT EXISTS branch_id uuid,
  ADD COLUMN IF NOT EXISTS gate_id uuid;

ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'branch_created';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'branch_updated';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'gate_created';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'gate_updated';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'branch_member_assigned';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'branch_member_removed';

-- Ensure every existing organization gets one default branch before visit backfill.
INSERT INTO public."Branches" (organization_id, name)
SELECT o.id, 'Main Branch'
FROM public."Organizations" o
WHERE NOT EXISTS (
  SELECT 1 FROM public."Branches" b WHERE b.organization_id = o.id
)
ON CONFLICT DO NOTHING;

UPDATE public."Appointments" a
SET branch_id = b.id
FROM public."Branches" b
WHERE a.branch_id IS NULL
  AND a.organization_id = b.organization_id
  AND lower(b.name) = 'main branch';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_branch_organization_fkey' AND conrelid = 'public."Appointments"'::regclass) THEN
    ALTER TABLE public."Appointments"
      ADD CONSTRAINT appointments_branch_organization_fkey
      FOREIGN KEY (branch_id, organization_id)
      REFERENCES public."Branches" (id, organization_id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_gate_branch_fkey' AND conrelid = 'public."Appointments"'::regclass) THEN
    ALTER TABLE public."Appointments"
      ADD CONSTRAINT appointments_gate_branch_fkey
      FOREIGN KEY (gate_id, organization_id, branch_id)
      REFERENCES public."Gates" (id, organization_id, branch_id) ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS appointments_org_branch_created_idx
  ON public."Appointments" (organization_id, branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS appointments_org_branch_gate_created_idx
  ON public."Appointments" (organization_id, branch_id, gate_id, created_at DESC);

-- Existing organization users can be assigned to branches as branch admins or staff.
-- The existing organization-admin role remains organization-wide and is not constrained by memberships.
INSERT INTO public."BranchMemberships" (user_id, organization_id, branch_id, access_role)
SELECT u.id, u.organization_id, b.id, 'staff'
FROM public."Users" u
JOIN public."Branches" b ON b.organization_id = u.organization_id
WHERE u.organization_id IS NOT NULL
  AND lower(b.name) = 'main branch'
  AND NOT EXISTS (
    SELECT 1 FROM public."BranchMemberships" existing
    WHERE existing.user_id = u.id AND existing.organization_id = u.organization_id
  )
ON CONFLICT (user_id, branch_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.visitmi_create_default_branch()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public."Branches" (organization_id, name)
  VALUES (NEW.id, 'Main Branch')
  ON CONFLICT (organization_id, (lower(btrim(name)))) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS organizations_create_default_branch ON public."Organizations";
CREATE TRIGGER organizations_create_default_branch
AFTER INSERT ON public."Organizations"
FOR EACH ROW EXECUTE FUNCTION public.visitmi_create_default_branch();

CREATE OR REPLACE FUNCTION public.visitmi_assign_default_appointment_branch()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.branch_id IS NULL AND NEW.organization_id IS NOT NULL THEN
    SELECT id INTO NEW.branch_id
    FROM public."Branches"
    WHERE organization_id = NEW.organization_id AND is_active IS TRUE
    ORDER BY created_at, id
    LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS appointments_assign_default_branch ON public."Appointments";
CREATE TRIGGER appointments_assign_default_branch
BEFORE INSERT ON public."Appointments"
FOR EACH ROW EXECUTE FUNCTION public.visitmi_assign_default_appointment_branch();

INSERT INTO public."SchemaMigrations" (id)
VALUES ('013-branches-and-gates-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
