BEGIN;

CREATE TABLE IF NOT EXISTS public."SubscriptionEmailOutbox" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key character varying(200) NOT NULL UNIQUE,
  organization_id uuid NOT NULL REFERENCES public."Organizations"(id) ON DELETE CASCADE,
  email_type character varying(50) NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  status character varying(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sending', 'sent')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamp with time zone NOT NULL DEFAULT now(),
  claim_expires_at timestamp with time zone,
  sent_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS subscription_email_outbox_pending_idx
  ON public."SubscriptionEmailOutbox" (next_attempt_at, created_at)
  WHERE status = 'pending';

INSERT INTO public."SchemaMigrations" (id)
VALUES ('035-subscription-email-outbox-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
