BEGIN;

CREATE TABLE IF NOT EXISTS public."RazorpayCurrencyPlanMappings" (
  tier character varying(100) NOT NULL
    CHECK (tier = lower(tier) AND tier ~ '^[a-z][a-z0-9]*_(monthly|yearly)$'),
  currency character varying(3) NOT NULL
    CHECK (currency IN ('INR', 'EUR', 'USD', 'JPY', 'GBP')),
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  razorpay_plan_id character varying(100) NOT NULL
    CHECK (razorpay_plan_id ~ '^plan_[A-Za-z0-9]+$'),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY (tier, currency),
  UNIQUE (razorpay_plan_id),
  CHECK (currency <> 'JPY' OR amount = trunc(amount))
);

ALTER TABLE public."PendingOrganizationSignups"
  ADD COLUMN IF NOT EXISTS currency character varying(3) NOT NULL DEFAULT 'INR'
    CHECK (currency IN ('INR', 'EUR', 'USD', 'JPY', 'GBP'));

ALTER TABLE public."OrganizationSubscriptions"
  ADD COLUMN IF NOT EXISTS currency character varying(3) NOT NULL DEFAULT 'INR'
    CHECK (currency IN ('INR', 'EUR', 'USD', 'JPY', 'GBP'));

-- Preserve existing INR subscription plans in the new currency mapping.
INSERT INTO public."RazorpayCurrencyPlanMappings" (
  tier, currency, amount, razorpay_plan_id
)
SELECT DISTINCT ON (lower(plan.type), plan.billing_interval)
  lower(plan.type) || '_' || CASE plan.billing_interval
    WHEN 'year' THEN 'yearly'
    ELSE 'monthly'
  END,
  'INR',
  plan.price,
  plan.razorpay_plan_id
FROM public."Plans" AS plan
WHERE plan.razorpay_plan_id IS NOT NULL
  AND lower(plan.type) IN ('basic', 'business')
  AND plan.billing_interval IN ('month', 'year')
ORDER BY lower(plan.type), plan.billing_interval,
         plan.is_active DESC, plan.created_at DESC NULLS LAST, plan.id
ON CONFLICT (tier, currency) DO NOTHING;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('032-razorpay-currency-plan-mapping-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
