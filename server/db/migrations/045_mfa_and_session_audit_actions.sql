-- Add audit actions for MFA lifecycle and session management
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'mfa_setup_reauthenticated';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'mfa_setup_started';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'mfa_enabled';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'mfa_setup_cancelled';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'signin_mfa';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'mfa_disabled';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'sessions_revoked';

INSERT INTO public."SchemaMigrations" (id)
VALUES ('045-mfa-and-session-audit-actions-v1')
ON CONFLICT (id) DO NOTHING;
