BEGIN;

CREATE TABLE IF NOT EXISTS public."PendingOrganizationSubscriptionStarts" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public."Organizations"(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public."Plans"(id),
  razorpay_subscription_id varchar(100) UNIQUE,
  razorpay_payment_id varchar(100),
  status varchar(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed', 'expired', 'failed')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 minutes'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pending_organization_subscription_starts_idx
  ON public."PendingOrganizationSubscriptionStarts" (organization_id, created_at DESC);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('029-organization-subscription-start-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
