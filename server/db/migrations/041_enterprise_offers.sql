BEGIN;

CREATE TABLE IF NOT EXISTS public."EnterpriseOffers" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public."Organizations"(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public."Plans"(id) ON DELETE RESTRICT,
  status varchar(20) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'quoted', 'converted', 'closed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS enterprise_offers_one_open_per_org_idx
  ON public."EnterpriseOffers" (organization_id)
  WHERE status IN ('draft', 'quoted');

ALTER TABLE public."PendingOrganizationSubscriptionRenewals"
  ADD COLUMN IF NOT EXISTS enterprise_offer_id uuid
    REFERENCES public."EnterpriseOffers"(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS pending_enterprise_offer_renewal_idx
  ON public."PendingOrganizationSubscriptionRenewals" (enterprise_offer_id)
  WHERE enterprise_offer_id IS NOT NULL AND status IN ('offered', 'pending', 'completed');

INSERT INTO public."SchemaMigrations" (id)
VALUES ('041-enterprise-offers-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
