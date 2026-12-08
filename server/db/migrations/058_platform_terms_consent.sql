ALTER TABLE "Appointments"
  ADD COLUMN IF NOT EXISTS "platform_terms_accepted" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "platform_terms_accepted_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "platform_terms_version" TEXT;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('058-platform-terms-consent-v1')
ON CONFLICT (id) DO NOTHING;
