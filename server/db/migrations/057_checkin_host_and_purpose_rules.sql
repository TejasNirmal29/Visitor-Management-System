-- Migration 057: Support optional Whom to Meet (require_host) and Purpose of Meeting (require_purpose)

ALTER TABLE "Appointments"
  ALTER COLUMN employee_id DROP NOT NULL;

UPDATE "Organizations"
SET checkin_form_config = COALESCE(checkin_form_config, '{}'::jsonb)
  || CASE WHEN checkin_form_config ? 'require_host' THEN '{}'::jsonb ELSE '{"require_host": true}'::jsonb END
  || CASE WHEN checkin_form_config ? 'require_purpose' THEN '{}'::jsonb ELSE '{"require_purpose": true}'::jsonb END;

ALTER TABLE "Organizations"
  ALTER COLUMN checkin_form_config
  SET DEFAULT '{"require_id_document": false, "require_id_document_upload": false, "require_visitor_photo": true, "require_company": true, "require_laptop": false, "require_vehicle": false, "require_email": true, "require_phone": true, "require_host": true, "require_purpose": true}'::jsonb;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('057-checkin-host-and-purpose-rules-v1')
ON CONFLICT (id) DO NOTHING;
