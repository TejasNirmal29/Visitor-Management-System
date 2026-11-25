BEGIN;

-- 1. Ensure default disclaimer keys exist in Organizations.checkin_form_config
UPDATE public."Organizations"
SET checkin_form_config = checkin_form_config || jsonb_build_object(
  'require_disclaimer', COALESCE((checkin_form_config->>'require_disclaimer')::boolean, false),
  'disclaimer_text', COALESCE(checkin_form_config->>'disclaimer_text', 'I confirm that the details provided are accurate and agree to follow all visitor safety, security, and confidentiality policies while on the premises.')
)
WHERE checkin_form_config IS NOT NULL;

-- 2. Add audit column to Appointments table
ALTER TABLE public."Appointments"
  ADD COLUMN IF NOT EXISTS disclaimer_accepted boolean NOT NULL DEFAULT false;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('052-checkin-disclaimer-config-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
