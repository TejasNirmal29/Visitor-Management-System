ALTER TABLE public."Organizations"
  ADD COLUMN IF NOT EXISTS subscription_ends_on date;

CREATE TABLE IF NOT EXISTS public."OrganizationAlertStates" (
  organization_id uuid NOT NULL REFERENCES public."Organizations"(id) ON DELETE CASCADE,
  alert_key text NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, alert_key)
);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('017-organization-plan-alerts-v1')
ON CONFLICT (id) DO NOTHING;
