BEGIN;

-- Cancelling a Business-at-renewal subscription must not erase the remaining
-- free Basic trial access when Razorpay had already cancelled its trial mandate.
UPDATE public."Organizations" organization
SET subscription_ends_on = (
  (source.start_at AT TIME ZONE 'Asia/Kolkata')::date - 1
)
FROM public."OrganizationSubscriptions" source
JOIN public."Plans" source_plan ON source_plan.id = source.plan_id
WHERE source.organization_id = organization.id
  AND source.plan_id = organization.plan_id
  AND lower(source_plan.type) = 'basic'
  AND source_plan.trial_days > 0
  AND source.status IN ('cancelled', 'completed', 'expired')
  AND source.start_at > now()
  AND source.current_start IS NULL
  AND source.current_end IS NULL
  AND (organization.subscription_ends_on IS NULL OR organization.subscription_ends_on < CURRENT_DATE)
  AND EXISTS (
    SELECT 1
    FROM public."PendingOrganizationSubscriptionRenewals" cancelled_change
    JOIN public."Plans" target_plan ON target_plan.id = cancelled_change.plan_id
    WHERE cancelled_change.organization_id = organization.id
      AND cancelled_change.source_subscription_id = source.razorpay_subscription_id
      AND cancelled_change.status = 'cancelled'
      AND cancelled_change.start_at > now()
      AND lower(target_plan.type) = 'business'
  );

INSERT INTO public."SchemaMigrations" (id)
VALUES ('040-restore-basic-trial-after-cancelled-upgrade-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
