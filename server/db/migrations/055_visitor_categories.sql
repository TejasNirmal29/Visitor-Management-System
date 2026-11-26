BEGIN;

-- 1. Ensure visitor_category exists on Appointments
ALTER TABLE public."Appointments"
  ADD COLUMN IF NOT EXISTS visitor_category varchar(100) DEFAULT 'guest';

-- 2. Ensure visitor_category exists on Visitors
ALTER TABLE public."Visitors"
  ADD COLUMN IF NOT EXISTS visitor_category varchar(100) DEFAULT 'guest';

-- 3. Index for performant category filtering and reports
CREATE INDEX IF NOT EXISTS appointments_org_category_idx
  ON public."Appointments" (organization_id, visitor_category);

-- 4. Update Organizations.checkin_form_config with visitor category defaults
UPDATE public."Organizations"
SET checkin_form_config = checkin_form_config || jsonb_build_object(
  'require_visitor_category', COALESCE((checkin_form_config->>'require_visitor_category')::boolean, false),
  'enabled_default_categories', COALESCE(
    checkin_form_config->'enabled_default_categories',
    '["guest", "contractor", "vendor", "technician", "auditor", "consultant", "interviewee", "delivery"]'::jsonb
  ),
  'custom_visitor_categories', COALESCE(checkin_form_config->'custom_visitor_categories', '[]'::jsonb),
  'default_visitor_category', COALESCE(checkin_form_config->>'default_visitor_category', 'guest')
)
WHERE checkin_form_config IS NOT NULL;

-- 5. Record migration ledger entry
INSERT INTO public."SchemaMigrations" (id)
VALUES ('055-visitor-categories-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
