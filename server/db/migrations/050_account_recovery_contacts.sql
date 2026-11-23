BEGIN;

ALTER TABLE public."Users"
  ADD COLUMN IF NOT EXISTS recovery_email VARCHAR(254),
  ADD COLUMN IF NOT EXISTS recovery_phone VARCHAR(20),
  ADD COLUMN IF NOT EXISTS is_recovery_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_recovery_phone_verified BOOLEAN NOT NULL DEFAULT FALSE;

DROP TABLE IF EXISTS public."RecoveryOtps" CASCADE;

CREATE TABLE public."RecoveryOtps" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public."Users"(id) ON DELETE CASCADE,
  type VARCHAR(10) NOT NULL CHECK (type IN ('email', 'phone')),
  target_value VARCHAR(254) NOT NULL,
  otp_hash VARCHAR(255) NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS recovery_otps_user_type_idx
  ON public."RecoveryOtps" (user_id, type);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('050-account-recovery-contacts-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
