-- Additive MFA enrollment lifecycle and user-wide session revocation state.
-- Existing inactive TOTP ciphertext is retained as an expired pending setup;
-- users may start a fresh, recently reauthenticated setup without losing an
-- active authenticator. Active secrets remain in totp_secret_enc.
BEGIN;

ALTER TABLE public."Users"
    ADD COLUMN IF NOT EXISTS totp_pending_secret_enc text,
    ADD COLUMN IF NOT EXISTS totp_pending_expires_at timestamp with time zone,
    ADD COLUMN IF NOT EXISTS session_version bigint NOT NULL DEFAULT 0;

UPDATE public."Users"
SET totp_pending_secret_enc = totp_secret_enc,
    totp_pending_expires_at = NOW() - INTERVAL '1 second',
    totp_secret_enc = NULL
WHERE is_2fa_enabled = false
  AND totp_pending_secret_enc IS NULL
  AND totp_secret_enc IS NOT NULL;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('009-mfa-session-hardening-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
