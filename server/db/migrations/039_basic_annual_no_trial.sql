BEGIN;

UPDATE public."Plans"
SET trial_days = 0
WHERE lower(type) = 'basic'
  AND billing_interval = 'year'
  AND trial_days <> 0;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('039-basic-annual-no-trial-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
