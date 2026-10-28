BEGIN;

CREATE TABLE IF NOT EXISTS public."RazorpayPlanCurrencyMappings" (
  plan_id uuid NOT NULL REFERENCES public."Plans"(id) ON DELETE CASCADE,
  currency character varying(3) NOT NULL
    CHECK (currency IN ('INR', 'EUR', 'USD', 'JPY', 'GBP')),
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  razorpay_plan_id character varying(100) NOT NULL
    CHECK (razorpay_plan_id ~ '^plan_[A-Za-z0-9]+$'),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, currency),
  CHECK (currency <> 'JPY' OR amount = trunc(amount))
);

ALTER TABLE public."PendingOrganizationSubscriptionStarts"
  ADD COLUMN IF NOT EXISTS currency character varying(3) NOT NULL DEFAULT 'INR'
    CHECK (currency IN ('INR', 'EUR', 'USD', 'JPY', 'GBP'));

ALTER TABLE public."PendingOrganizationSubscriptionRenewals"
  ADD COLUMN IF NOT EXISTS currency character varying(3) NOT NULL DEFAULT 'INR'
    CHECK (currency IN ('INR', 'EUR', 'USD', 'JPY', 'GBP'));

-- Store each plan's INR provider mapping independently. Older rows are copied
-- from the plan catalog; the old tier mapping remains available for rollback.
INSERT INTO public."RazorpayPlanCurrencyMappings" (
  plan_id, currency, amount, razorpay_plan_id
)
SELECT plan.id, 'INR', plan.price, plan.razorpay_plan_id
FROM public."Plans" plan
WHERE plan.razorpay_plan_id IS NOT NULL
  AND plan.price IS NOT NULL
  AND plan.price > 0
ON CONFLICT (plan_id, currency) DO NOTHING;

-- Legacy foreign-currency entries represented one public price per tier.
-- Attach them to the canonical public Basic/Business row selected by checkout.
WITH canonical_public_plans AS (
  SELECT DISTINCT ON (
    lower(plan.type),
    plan.billing_interval
  )
    plan.id,
    lower(plan.type) || '_' || CASE plan.billing_interval
      WHEN 'year' THEN 'yearly'
      ELSE 'monthly'
    END AS tier
  FROM public."Plans" plan
  WHERE plan.is_active IS TRUE
    AND plan.is_public IS TRUE
    AND lower(plan.type) IN ('basic', 'business')
    AND plan.billing_interval IN ('month', 'year')
  ORDER BY lower(plan.type), plan.billing_interval,
           (plan.razorpay_plan_id IS NOT NULL) DESC,
           plan.created_at DESC NULLS LAST,
           plan.id
)
INSERT INTO public."RazorpayPlanCurrencyMappings" (
  plan_id, currency, amount, razorpay_plan_id
)
SELECT canonical.id, mapping.currency, mapping.amount, mapping.razorpay_plan_id
FROM public."RazorpayCurrencyPlanMappings" mapping
JOIN canonical_public_plans canonical ON canonical.tier = mapping.tier
WHERE mapping.currency <> 'INR'
ON CONFLICT (plan_id, currency) DO NOTHING;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('033-plan-currency-mappings-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
