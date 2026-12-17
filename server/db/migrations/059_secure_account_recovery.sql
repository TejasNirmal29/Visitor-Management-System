BEGIN;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS mfa_enrollment_required boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS public."PasswordRecoveryTokens" (
  token_hash char(64) PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public."Users"(id) ON DELETE CASCADE,
  organization_id uuid,
  session_version bigint NOT NULL,
  destination text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "PasswordRecoveryTokens_user_idx" ON public."PasswordRecoveryTokens"(user_id);
CREATE TABLE IF NOT EXISTS public."RecoveryEmailChallenges" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public."Users"(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  session_version bigint NOT NULL,
  email text NOT NULL,
  otp_hash char(64) NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "RecoveryEmailChallenges_user_idx" ON public."RecoveryEmailChallenges"(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS public."MfaBackupCodes" (
  user_id uuid NOT NULL REFERENCES public."Users"(id) ON DELETE CASCADE,
  code_hash char(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id, code_hash)
);
CREATE TABLE IF NOT EXISTS public."MfaRecoveryRequests" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public."Users"(id) ON DELETE CASCADE,
  organization_id uuid,
  session_version bigint NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','expired')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  approved_by uuid REFERENCES public."Users"(id) ON DELETE SET NULL,
  verification_reference text
);
CREATE INDEX IF NOT EXISTS "MfaRecoveryRequests_pending_idx" ON public."MfaRecoveryRequests"(user_id, status, expires_at);
CREATE TABLE IF NOT EXISTS public."RecoverySecurityLimits" (
  user_id uuid NOT NULL REFERENCES public."Users"(id) ON DELETE CASCADE,
  purpose text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id, purpose)
);
CREATE TABLE IF NOT EXISTS public."SecurityNotifications" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient text NOT NULL,
  event text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  sent_at timestamptz
);
CREATE INDEX IF NOT EXISTS "SecurityNotifications_pending_idx" ON public."SecurityNotifications"(available_at) WHERE sent_at IS NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."PasswordRecoveryTokens", public."RecoveryEmailChallenges",
  public."MfaBackupCodes", public."MfaRecoveryRequests", public."RecoverySecurityLimits", public."SecurityNotifications" TO visitmi_app;
INSERT INTO public."SchemaMigrations" (id) VALUES ('059-secure-account-recovery-v1') ON CONFLICT (id) DO NOTHING;
COMMIT;
