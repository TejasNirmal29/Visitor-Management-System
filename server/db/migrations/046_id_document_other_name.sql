BEGIN;

ALTER TABLE public."Appointments"
  ADD COLUMN IF NOT EXISTS id_document_name varchar(100) DEFAULT NULL;

ALTER TABLE public."Visitors"
  ADD COLUMN IF NOT EXISTS id_document_name varchar(100) DEFAULT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO visitmi_app;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('046-id-document-other-name-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
