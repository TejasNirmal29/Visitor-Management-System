-- Gate assignments record a person's usual check-in location, not their access.
BEGIN;

UPDATE public."BranchMemberships"
SET access_role = 'staff', updated_at = now()
WHERE access_role = 'gate_operator';

ALTER TABLE public."BranchMemberships"
  DROP CONSTRAINT IF EXISTS "BranchMemberships_access_role_check",
  DROP CONSTRAINT IF EXISTS branch_memberships_access_role_check;

ALTER TABLE public."BranchMemberships"
  ADD CONSTRAINT branch_memberships_access_role_check
  CHECK (access_role IN ('branch_admin', 'staff'));

INSERT INTO public."SchemaMigrations" (id)
VALUES ('015-usual-gate-assignments-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
