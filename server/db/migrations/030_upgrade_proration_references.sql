BEGIN;

ALTER TABLE public."PendingOrganizationSubscriptionRenewals"
  ADD COLUMN IF NOT EXISTS razorpay_order_id character varying(100),
  ADD COLUMN IF NOT EXISTS proration_payment_id character varying(100);

-- Older upgrade attempts stored the prorated order or payment in the generic
-- payment column. Move those references without changing renewal records.
UPDATE public."PendingOrganizationSubscriptionRenewals" change
SET razorpay_order_id = change.razorpay_payment_id
WHERE change.razorpay_order_id IS NULL
  AND left(change.razorpay_payment_id, 6) = 'order_';

UPDATE public."PendingOrganizationSubscriptionRenewals" change
SET proration_payment_id = change.razorpay_payment_id
FROM public."OrganizationSubscriptions" source
WHERE change.proration_payment_id IS NULL
  AND change.status = 'pending'
  AND left(change.razorpay_payment_id, 4) = 'pay_'
  AND source.organization_id = change.organization_id
  AND source.razorpay_subscription_id = change.source_subscription_id
  AND source.plan_id <> change.plan_id;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('030-upgrade-proration-references-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;