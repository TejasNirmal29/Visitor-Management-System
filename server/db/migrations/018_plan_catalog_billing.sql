ALTER TABLE public."Plans"
  ADD COLUMN IF NOT EXISTS list_price numeric(10,2),
  ADD COLUMN IF NOT EXISTS billing_interval character varying(20) NOT NULL DEFAULT 'month',
  ADD COLUMN IF NOT EXISTS trial_days integer NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."Plans"'::regclass
      AND conname = 'plans_billing_interval_check'
  ) THEN
    ALTER TABLE public."Plans"
      ADD CONSTRAINT plans_billing_interval_check
      CHECK (billing_interval IN ('month', 'year'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."Plans"'::regclass
      AND conname = 'plans_trial_days_check'
  ) THEN
    ALTER TABLE public."Plans"
      ADD CONSTRAINT plans_trial_days_check
      CHECK (trial_days BETWEEN 0 AND 365);
  END IF;
END $$;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('018-plan-catalog-billing-v1')
ON CONFLICT (id) DO NOTHING;
