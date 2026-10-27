ALTER TABLE public."Notifications"
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS type text NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS link text,
  ADD COLUMN IF NOT EXISTS branch_id uuid,
  ADD COLUMN IF NOT EXISTS read_at timestamptz;

UPDATE public."Notifications"
SET title = COALESCE(NULLIF(BTRIM(title), ''), 'Notification')
WHERE title IS NULL OR BTRIM(title) = '';

ALTER TABLE public."Notifications"
  ALTER COLUMN title SET DEFAULT 'Notification',
  ALTER COLUMN title SET NOT NULL;

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON public."Notifications" (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS notifications_unread_user_created_idx
  ON public."Notifications" (user_id, created_at DESC)
  WHERE read_at IS NULL;

CREATE INDEX IF NOT EXISTS notifications_org_branch_created_idx
  ON public."Notifications" (organization_id, branch_id, created_at DESC);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('016-notification-inbox-v1')
ON CONFLICT (id) DO NOTHING;
