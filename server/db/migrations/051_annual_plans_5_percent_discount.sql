BEGIN;

-- Update annual pricing for the 3 standard public tiers with a 5% discount on the full 12-month base:
-- Basic:      ₹999 * 12 = ₹11,988  - 5% (₹599.40)   = ₹11,388.60 (GST excluded)
-- Business:   ₹2,499 * 12 = ₹29,988 - 5% (₹1,499.40) = ₹28,488.60 (GST excluded)
-- Enterprise: ₹4,999 * 12 = ₹59,988 - 5% (₹2,999.40) = ₹56,988.60 (GST excluded)
UPDATE public."Plans"
SET price = 11388.60,
    razorpay_plan_id = NULL
WHERE lower(type) = 'basic'
  AND billing_interval = 'year'
  AND is_public IS TRUE;

UPDATE public."Plans"
SET price = 28488.60,
    razorpay_plan_id = NULL
WHERE lower(type) = 'business'
  AND billing_interval = 'year'
  AND is_public IS TRUE;

UPDATE public."Plans"
SET price = 56988.60,
    razorpay_plan_id = NULL
WHERE lower(type) = 'enterprise'
  AND billing_interval = 'year'
  AND is_public IS TRUE;

-- Clear stale INR provider mappings for annual plans so fresh ones auto-provision upon checkout
DELETE FROM public."RazorpayPlanCurrencyMappings"
WHERE currency = 'INR'
  AND plan_id IN (
    SELECT id FROM public."Plans"
    WHERE billing_interval = 'year'
      AND is_public IS TRUE
  );

-- Clear stale GST-inclusive tax plan mappings so the engine auto-creates matching Razorpay plans
DELETE FROM public."RazorpaySubscriptionTaxPlanMappings"
WHERE plan_id IN (
  SELECT id FROM public."Plans"
  WHERE billing_interval = 'year'
    AND is_public IS TRUE
);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('051-annual-plans-5-percent-discount-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
