BEGIN;

-- Keep admin-entered plan amounts tax-exclusive. This table stores provider
-- plans by the tax profile actually charged, so domestic GST prices do not
-- overwrite the existing currency/base-price mapping.
CREATE TABLE IF NOT EXISTS public."RazorpaySubscriptionTaxPlanMappings" (
  plan_id uuid NOT NULL REFERENCES public."Plans"(id) ON DELETE CASCADE,
  currency character varying(3) NOT NULL CHECK (currency IN ('INR', 'EUR', 'USD', 'JPY', 'GBP')),
  tax_jurisdiction character varying(16) NOT NULL,
  tax_rate_bps integer NOT NULL CHECK (tax_rate_bps >= 0 AND tax_rate_bps <= 10000),
  taxable_amount numeric(14, 2) NOT NULL CHECK (taxable_amount > 0),
  tax_amount numeric(14, 2) NOT NULL CHECK (tax_amount >= 0),
  gross_amount numeric(14, 2) NOT NULL CHECK (gross_amount = taxable_amount + tax_amount),
  razorpay_plan_id character varying(100) NOT NULL UNIQUE CHECK (razorpay_plan_id ~ '^plan_[A-Za-z0-9]+$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, currency, tax_jurisdiction, tax_rate_bps),
  CHECK (currency <> 'JPY' OR (taxable_amount = trunc(taxable_amount) AND tax_amount = trunc(tax_amount)))
);

ALTER TABLE public."PendingOrganizationSignups"
  ADD COLUMN IF NOT EXISTS taxable_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS tax_rate_bps integer,
  ADD COLUMN IF NOT EXISTS tax_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS gross_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS tax_jurisdiction character varying(16);

ALTER TABLE public."OrganizationSubscriptions"
  ADD COLUMN IF NOT EXISTS price numeric(14, 2),
  ADD COLUMN IF NOT EXISTS taxable_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS tax_rate_bps integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gross_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS tax_jurisdiction character varying(16) NOT NULL DEFAULT 'UNKNOWN';

ALTER TABLE public."PendingOrganizationSubscriptionStarts"
  ADD COLUMN IF NOT EXISTS taxable_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS tax_rate_bps integer,
  ADD COLUMN IF NOT EXISTS tax_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS gross_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS tax_jurisdiction character varying(16);

ALTER TABLE public."PendingOrganizationSubscriptionRenewals"
  ADD COLUMN IF NOT EXISTS taxable_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS tax_rate_bps integer,
  ADD COLUMN IF NOT EXISTS tax_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS gross_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS tax_jurisdiction character varying(16);

UPDATE public."OrganizationSubscriptions"
SET price = COALESCE("OrganizationSubscriptions".price, (
      SELECT mapping.amount FROM public."RazorpayPlanCurrencyMappings" mapping
      WHERE mapping.plan_id = "OrganizationSubscriptions".plan_id
        AND mapping.currency = "OrganizationSubscriptions".currency
    ), plan.price),
    taxable_amount = COALESCE(taxable_amount, (
      SELECT mapping.amount FROM public."RazorpayPlanCurrencyMappings" mapping
      WHERE mapping.plan_id = "OrganizationSubscriptions".plan_id
        AND mapping.currency = "OrganizationSubscriptions".currency
    ), plan.price),
    gross_amount = COALESCE(gross_amount, (
      SELECT mapping.amount FROM public."RazorpayPlanCurrencyMappings" mapping
      WHERE mapping.plan_id = "OrganizationSubscriptions".plan_id
        AND mapping.currency = "OrganizationSubscriptions".currency
    ), plan.price)
FROM public."Plans" plan
WHERE plan.id = "OrganizationSubscriptions".plan_id
  AND (taxable_amount IS NULL OR gross_amount IS NULL);

CREATE TABLE IF NOT EXISTS public."OrganizationSubscriptionCharges" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  razorpay_event_id character varying(100) NOT NULL UNIQUE,
  razorpay_payment_id character varying(100) UNIQUE,
  razorpay_subscription_id character varying(100) NOT NULL,
  organization_id uuid NOT NULL REFERENCES public."Organizations"(id) ON DELETE CASCADE,
  currency character varying(3) NOT NULL,
  tax_jurisdiction character varying(16) NOT NULL,
  tax_rate_bps integer NOT NULL CHECK (tax_rate_bps >= 0 AND tax_rate_bps <= 10000),
  taxable_amount numeric(14, 2) NOT NULL CHECK (taxable_amount >= 0),
  tax_amount numeric(14, 2) NOT NULL CHECK (tax_amount >= 0),
  gross_amount numeric(14, 2) NOT NULL CHECK (gross_amount = taxable_amount + tax_amount),
  amount_charged numeric(14, 2) NOT NULL CHECK (amount_charged >= 0),
  tax_collected boolean NOT NULL DEFAULT false,
  charged_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS organization_subscription_charges_org_date_idx
  ON public."OrganizationSubscriptionCharges" (organization_id, charged_at DESC);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('036-subscription-gst-pricing-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
