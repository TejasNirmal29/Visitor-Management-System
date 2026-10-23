-- A team account can belong to only one branch in an organization.
-- Preserve a branch manager assignment when resolving existing duplicate memberships;
-- otherwise keep the most recently updated branch assignment. Gate assignments on
-- discarded memberships are removed by the membership foreign key cascade.
BEGIN;

WITH ranked_memberships AS (
  SELECT user_id, branch_id,
    row_number() OVER (
      PARTITION BY user_id
      ORDER BY (access_role = 'branch_admin') DESC, updated_at DESC, created_at DESC, branch_id
    ) AS membership_rank
  FROM public."BranchMemberships"
), duplicate_memberships AS (
  SELECT user_id, branch_id
  FROM ranked_memberships
  WHERE membership_rank > 1
)
DELETE FROM public."BranchMemberships" bm
USING duplicate_memberships duplicates
WHERE bm.user_id = duplicates.user_id
  AND bm.branch_id = duplicates.branch_id;

CREATE UNIQUE INDEX IF NOT EXISTS branch_memberships_one_branch_per_user_idx
  ON public."BranchMemberships" (user_id);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('021-single-branch-membership-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
