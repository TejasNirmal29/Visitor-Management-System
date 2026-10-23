CREATE TABLE IF NOT EXISTS public."PendingOrganizationSignups" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public."Plans"(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  details jsonb NOT NULL,
  admin_password_hash character varying(255) NOT NULL,
  razorpay_subscription_id character varying(100) UNIQUE,
  razorpay_payment_id character varying(100),
  status character varying(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed', 'expired', 'failed')),
  organization_id uuid REFERENCES public."Organizations"(id),
  expires_at timestamp with time zone NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pending_org_signups_expiry_idx
  ON public."PendingOrganizationSignups" (expires_at)
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public."OrganizationSubscriptions" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public."Organizations"(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public."Plans"(id),
  razorpay_plan_id character varying(100) NOT NULL,
  razorpay_subscription_id character varying(100) NOT NULL UNIQUE,
  razorpay_payment_id character varying(100) UNIQUE,
  quantity integer NOT NULL CHECK (quantity > 0),
  status character varying(30) NOT NULL,
  start_at timestamp with time zone,
  current_start timestamp with time zone,
  current_end timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS organization_subscriptions_org_created_idx
  ON public."OrganizationSubscriptions" (organization_id, created_at DESC);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('024-saas-subscription-checkout-v1')
ON CONFLICT (id) DO NOTHING;
