BEGIN;

-- Ensure all public self-serve subscription plans offer a 30-day trial period
UPDATE public."Plans"
SET trial_days = 30
WHERE is_public IS TRUE;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('048-all-plans-thirty-day-trial-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
