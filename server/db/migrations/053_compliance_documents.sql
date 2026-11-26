BEGIN;

-- 1. Ensure default compliance document keys exist in Organizations.checkin_form_config
UPDATE public."Organizations"
SET checkin_form_config = checkin_form_config || jsonb_build_object(
  'require_compliance_documents', COALESCE((checkin_form_config->>'require_compliance_documents')::boolean, false),
  'compliance_documents', COALESCE(checkin_form_config->'compliance_documents', '[]'::jsonb)
)
WHERE checkin_form_config IS NOT NULL;

-- 2. Add compliance_documents column to Appointments table
ALTER TABLE public."Appointments"
  ADD COLUMN IF NOT EXISTS compliance_documents jsonb DEFAULT '[]'::jsonb;

-- 3. Add compliance_documents column to Visitors table (for profile reuse on return visits)
ALTER TABLE public."Visitors"
  ADD COLUMN IF NOT EXISTS compliance_documents jsonb DEFAULT '[]'::jsonb;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('053-compliance-documents-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
