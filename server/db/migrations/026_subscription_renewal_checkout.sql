BEGIN;

CREATE TABLE IF NOT EXISTS public."PendingOrganizationSubscriptionRenewals" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public."Organizations"(id) ON DELETE CASCADE,
  source_subscription_id character varying(100) NOT NULL,
  plan_id uuid NOT NULL REFERENCES public."Plans"(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  start_at timestamp with time zone NOT NULL,
  razorpay_subscription_id character varying(100) UNIQUE,
  razorpay_payment_id character varying(100),
  status character varying(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed', 'expired', 'failed')),
  expires_at timestamp with time zone NOT NULL DEFAULT (now() + interval '30 minutes'),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pending_org_subscription_renewals_idx
  ON public."PendingOrganizationSubscriptionRenewals" (organization_id, created_at DESC);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('026-subscription-renewal-checkout-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
