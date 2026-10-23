ALTER TABLE public."Plans"
  ADD COLUMN IF NOT EXISTS razorpay_plan_id character varying(100);

CREATE UNIQUE INDEX IF NOT EXISTS plans_razorpay_plan_id_unique
  ON public."Plans" (razorpay_plan_id)
  WHERE razorpay_plan_id IS NOT NULL;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('023-razorpay-plan-catalog-v1')
ON CONFLICT (id) DO NOTHING;
