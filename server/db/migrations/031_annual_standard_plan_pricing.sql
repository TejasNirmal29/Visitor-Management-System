BEGIN;

-- Standard public pricing is organization-based, with separate monthly and
-- annual Razorpay plans. Enterprise amounts are starting prices; customer
-- packages still require an agreed private quote.
UPDATE public."Plans" AS plan
SET price = pricing.monthly_price,
    list_price = NULL,
    razorpay_plan_id = CASE
      WHEN plan.price IS DISTINCT FROM pricing.monthly_price THEN NULL
      ELSE plan.razorpay_plan_id
    END
FROM (VALUES
  ('basic', 999::numeric, 9999::numeric),
  ('business', 2499::numeric, 24999::numeric),
  ('enterprise', 4999::numeric, 49999::numeric)
) AS pricing(plan_type, monthly_price, annual_price)
WHERE lower(plan.type) = pricing.plan_type
  AND plan.billing_interval = 'month'
  AND plan.is_active IS TRUE
  AND plan.is_public IS TRUE;

UPDATE public."Plans" AS plan
SET price = pricing.annual_price,
    list_price = NULL,
    razorpay_plan_id = CASE
      WHEN plan.price IS DISTINCT FROM pricing.annual_price THEN NULL
      ELSE plan.razorpay_plan_id
    END
FROM (VALUES
  ('basic', 999::numeric, 9999::numeric),
  ('business', 2499::numeric, 24999::numeric),
  ('enterprise', 4999::numeric, 49999::numeric)
) AS pricing(plan_type, monthly_price, annual_price)
WHERE lower(plan.type) = pricing.plan_type
  AND plan.billing_interval = 'year'
  AND plan.is_active IS TRUE
  AND plan.is_public IS TRUE
  AND plan.razorpay_plan_id IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public."OrganizationSubscriptions" AS subscription
    WHERE subscription.plan_id = plan.id
  );

WITH standard_monthly AS (
  SELECT DISTINCT ON (lower(plan.type))
    plan.*,
    CASE lower(plan.type)
      WHEN 'basic' THEN 9999
      WHEN 'business' THEN 24999
      WHEN 'enterprise' THEN 49999
    END AS annual_price
  FROM public."Plans" AS plan
  WHERE lower(plan.type) IN ('basic', 'business', 'enterprise')
    AND plan.billing_interval = 'month'
    AND plan.is_active IS TRUE
    AND plan.is_public IS TRUE
  ORDER BY lower(plan.type), plan.created_at DESC NULLS LAST, plan.id
)
INSERT INTO public."Plans" (
  name, type, no_of_users, no_of_admins, no_of_visitors, storage_gb,
  features, description, support, price, list_price, billing_interval,
  trial_days, razorpay_plan_id, is_public, created_at, is_active
)
SELECT
  source.name, source.type, source.no_of_users, source.no_of_admins,
  source.no_of_visitors, source.storage_gb, source.features,
  source.description, source.support, source.annual_price, NULL, 'year',
  source.trial_days, NULL, TRUE, now(), TRUE
FROM standard_monthly AS source
WHERE NOT EXISTS (
  SELECT 1
  FROM public."Plans" AS annual
  WHERE lower(annual.type) = lower(source.type)
    AND annual.billing_interval = 'year'
    AND annual.is_active IS TRUE
    AND annual.is_public IS TRUE
);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('031-annual-standard-plan-pricing-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
