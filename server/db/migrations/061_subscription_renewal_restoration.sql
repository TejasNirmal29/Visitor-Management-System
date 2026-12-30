BEGIN;

ALTER TABLE public."PendingOrganizationSubscriptionRenewals"
  ADD COLUMN IF NOT EXISTS restores_renewal_id uuid
    REFERENCES public."PendingOrganizationSubscriptionRenewals" (id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS pending_org_renewal_restoration_once_idx
  ON public."PendingOrganizationSubscriptionRenewals" (restores_renewal_id)
  WHERE restores_renewal_id IS NOT NULL AND status IN ('pending', 'completed');

INSERT INTO public."SchemaMigrations" (id)
VALUES ('061-subscription-renewal-restoration-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
