-- Persist browser/device sessions so users can review and revoke sign-ins.
BEGIN;

CREATE TABLE IF NOT EXISTS public."AuthSessions" (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public."Users"(id) ON DELETE CASCADE,
  session_version bigint NOT NULL DEFAULT 0,
  user_agent text,
  ip_address inet,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS auth_sessions_user_active_idx
  ON public."AuthSessions" (user_id, last_seen_at DESC)
  WHERE revoked_at IS NULL;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('022-device-sessions-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
