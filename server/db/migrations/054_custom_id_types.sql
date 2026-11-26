BEGIN;

-- 1. Ensure custom ID document types and enabled default ID types exist in Organizations.checkin_form_config
UPDATE public."Organizations"
SET checkin_form_config = checkin_form_config || jsonb_build_object(
  'custom_id_types', COALESCE(checkin_form_config->'custom_id_types', '[]'::jsonb),
  'enabled_default_id_types', COALESCE(checkin_form_config->'enabled_default_id_types', '["aadhaar", "pan", "driving_license", "passport"]'::jsonb)
)
WHERE checkin_form_config IS NOT NULL;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('054-custom-id-types-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
