BEGIN;

CREATE TABLE IF NOT EXISTS public."VisitorBlacklist" (
  organization_id uuid NOT NULL REFERENCES public."Organizations"(id),
  visitor_id uuid NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 2000),
  created_by uuid NOT NULL REFERENCES public."Users"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_by uuid REFERENCES public."Users"(id),
  revoked_at timestamptz,
  PRIMARY KEY (organization_id, visitor_id),
  FOREIGN KEY (visitor_id, organization_id) REFERENCES public."Visitors"(id, organization_id)
);

CREATE TABLE IF NOT EXISTS public."VisitorBlacklistEvents" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  visitor_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('blacklisted', 'unblacklisted')),
  reason text,
  actor_id uuid NOT NULL REFERENCES public."Users"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (visitor_id, organization_id) REFERENCES public."Visitors"(id, organization_id)
);
CREATE INDEX IF NOT EXISTS "VisitorBlacklistEvents_visitor_idx"
  ON public."VisitorBlacklistEvents" (organization_id, visitor_id, created_at DESC);

ALTER TABLE public."Appointments"
  ADD COLUMN IF NOT EXISTS entry_decision text NOT NULL DEFAULT 'pending'
    CHECK (entry_decision IN ('pending', 'allowed', 'denied'));
ALTER TABLE public."Appointments" ADD COLUMN IF NOT EXISTS entry_decided_by uuid REFERENCES public."Users"(id);
ALTER TABLE public."Appointments" ADD COLUMN IF NOT EXISTS entry_decided_at timestamptz;
ALTER TABLE public."Appointments" ADD COLUMN IF NOT EXISTS blacklisted_at_check_in boolean NOT NULL DEFAULT false;

COMMIT;
