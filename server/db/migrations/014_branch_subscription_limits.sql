-- Add an optional branch allowance to subscription plans.
BEGIN;
ALTER TABLE public."Plans"
  ADD COLUMN IF NOT EXISTS no_of_branches integer CHECK (no_of_branches IS NULL OR no_of_branches >= 0);

CREATE UNIQUE INDEX IF NOT EXISTS branch_memberships_one_branch_admin_per_user_idx
  ON public."BranchMemberships" (user_id)
  WHERE access_role = 'branch_admin';

INSERT INTO public."SchemaMigrations" (id)
VALUES ('014-branch-subscription-limits-v1')
ON CONFLICT (id) DO NOTHING;
COMMIT;
