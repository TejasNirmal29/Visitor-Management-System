-- Validate constraints added as NOT VALID by migration 001 after historical
-- rows have been checked. PostgreSQL keeps normal reads/writes available while
-- validating; the transaction and lock timeout make an interrupted run safe.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '2min';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public."Appointments"'::regclass
          AND conname = 'Appointments_employee_org_fkey'
    ) THEN
        RAISE EXCEPTION 'Required constraint Appointments_employee_org_fkey is missing';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public."Appointments"'::regclass
          AND conname = 'chk_appointment_approve_reject_conflict'
    ) THEN
        RAISE EXCEPTION 'Required constraint chk_appointment_approve_reject_conflict is missing';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public."Appointments"'::regclass
          AND conname = 'chk_appointment_checkin_checkout_order'
    ) THEN
        RAISE EXCEPTION 'Required constraint chk_appointment_checkin_checkout_order is missing';
    END IF;
END
$$;

ALTER TABLE public."Appointments"
    VALIDATE CONSTRAINT "Appointments_employee_org_fkey";
ALTER TABLE public."Appointments"
    VALIDATE CONSTRAINT chk_appointment_approve_reject_conflict;
ALTER TABLE public."Appointments"
    VALIDATE CONSTRAINT chk_appointment_checkin_checkout_order;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('005-validate-appointment-constraints-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
