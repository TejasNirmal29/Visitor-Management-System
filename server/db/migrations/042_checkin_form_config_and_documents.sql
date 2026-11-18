BEGIN;

-- 1. Add checkin_form_config to Organizations
ALTER TABLE public."Organizations"
  ADD COLUMN IF NOT EXISTS checkin_form_config jsonb NOT NULL DEFAULT '{
    "require_id_document": false,
    "require_visitor_photo": true,
    "require_company": true,
    "require_laptop": false,
    "require_vehicle": false,
    "require_email": true,
    "require_phone": true
  }'::jsonb;

-- 2. Add id_document fields to Appointments
ALTER TABLE public."Appointments"
  ADD COLUMN IF NOT EXISTS id_document_type varchar(50) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS id_document_number varchar(100) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS id_document_url text DEFAULT NULL;

-- 3. Add id_document fields to Visitors
ALTER TABLE public."Visitors"
  ADD COLUMN IF NOT EXISTS id_document_type varchar(50) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS id_document_number varchar(100) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS id_document_url text DEFAULT NULL;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('042-checkin-form-config-and-documents-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
