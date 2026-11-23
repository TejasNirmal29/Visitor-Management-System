BEGIN;

-- Allow team members to belong to multiple branches simultaneously.
-- Retain branch_memberships_one_branch_admin_per_user_idx so that a user
-- remains a Branch Manager for at most one branch.
DROP INDEX IF EXISTS public.branch_memberships_one_branch_per_user_idx;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('049-multi-branch-memberships-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
