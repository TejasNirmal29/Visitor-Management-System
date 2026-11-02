BEGIN;

ALTER TABLE public."PendingOrganizationSubscriptionRenewals"
  DROP CONSTRAINT IF EXISTS "PendingOrganizationSubscriptionRenewals_status_check";

ALTER TABLE public."PendingOrganizationSubscriptionRenewals"
  ADD CONSTRAINT "PendingOrganizationSubscriptionRenewals_status_check"
  CHECK (status IN ('offered', 'pending', 'completed', 'expired', 'failed', 'cancelled'));

CREATE UNIQUE INDEX IF NOT EXISTS pending_org_enterprise_offer_idx
  ON public."PendingOrganizationSubscriptionRenewals" (organization_id)
  WHERE status = 'offered';

INSERT INTO public."SchemaMigrations" (id)
VALUES ('037-enterprise-upgrade-offers-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
