-- Add one-time, short-lived approval capabilities without changing appointment
-- records or invalidating existing data. Raw tokens are only emailed; the DB
-- stores SHA-256 hashes. New mail links require a token by design.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '2min';

CREATE UNIQUE INDEX IF NOT EXISTS "Appointments_id_organization_id_key"
  ON public."Appointments" (id, organization_id);

CREATE TABLE IF NOT EXISTS public."AppointmentApprovalTokens" (
  token_hash character(64) PRIMARY KEY,
  appointment_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  decision boolean NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT appointment_approval_tokens_appointment_org_fkey
    FOREIGN KEY (appointment_id, organization_id)
    REFERENCES public."Appointments" (id, organization_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS appointment_approval_tokens_expiry_idx
  ON public."AppointmentApprovalTokens" (expires_at);

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public."AppointmentApprovalTokens" TO visitmi_app;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('006-appointment-approval-tokens-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
