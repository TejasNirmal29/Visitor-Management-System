BEGIN;

ALTER TABLE public."PendingOrganizationSubscriptionRenewals"
  DROP CONSTRAINT IF EXISTS "PendingOrganizationSubscriptionRenewals_status_check";

ALTER TABLE public."PendingOrganizationSubscriptionRenewals"
  ADD CONSTRAINT "PendingOrganizationSubscriptionRenewals_status_check"
  CHECK (status IN ('pending', 'completed', 'expired', 'failed', 'cancelled'));

INSERT INTO public."SchemaMigrations" (id)
VALUES ('034-scheduled-plan-change-cancellation-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
