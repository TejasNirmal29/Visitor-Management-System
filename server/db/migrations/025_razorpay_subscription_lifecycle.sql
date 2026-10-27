BEGIN;

ALTER TABLE public."OrganizationSubscriptions"
  ADD COLUMN IF NOT EXISTS cancel_at_cycle_end boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_event_at timestamp with time zone;

CREATE TABLE IF NOT EXISTS public."RazorpayWebhookEvents" (
  event_id character varying(100) PRIMARY KEY,
  event_name character varying(100) NOT NULL,
  subscription_id character varying(100),
  received_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS razorpay_webhook_events_subscription_idx
  ON public."RazorpayWebhookEvents" (subscription_id, received_at DESC);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('025-razorpay-subscription-lifecycle-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
