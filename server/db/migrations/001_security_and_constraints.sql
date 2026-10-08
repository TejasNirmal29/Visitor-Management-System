-- ============================================================================
-- VisitMI Migration 001: Security Hardening & Constraints
-- Safe transactional migration. Expand-compatible with zero data loss.
-- ============================================================================

BEGIN;

-- Transaction-scoped timeouts: fail fast if locks cannot be acquired within 3s
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';

-- 1. Hardened EmailOtp Table (Adds columns, preserves existing rows)
ALTER TABLE public."EmailOtp"
    ADD COLUMN IF NOT EXISTS otp_hash character varying(64),
    ADD COLUMN IF NOT EXISTS attempts integer DEFAULT 0 NOT NULL,
    ADD COLUMN IF NOT EXISTS max_attempts integer DEFAULT 5 NOT NULL,
    ADD COLUMN IF NOT EXISTS cooldown_until timestamp with time zone,
    ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'legacy',
    ADD COLUMN IF NOT EXISTS verified_at timestamp with time zone;

-- Legacy plaintext codes are short-lived authentication material, not business
-- records. Preserve rows/IDs, but invalidate them and remove the plaintext.
UPDATE public."EmailOtp"
SET otp = NULL,
    otp_hash = NULL,
    expires_at = LEAST(COALESCE(expires_at, now()), now()),
    cooldown_until = now(),
    purpose = COALESCE(NULLIF(purpose, ''), 'legacy'),
    attempts = GREATEST(attempts, 0),
    max_attempts = GREATEST(max_attempts, 1)
WHERE otp IS NOT NULL OR purpose = 'legacy';

ALTER TABLE public."EmailOtp"
    DROP CONSTRAINT IF EXISTS "EmailOtp_attempts_check";
ALTER TABLE public."EmailOtp"
    ADD CONSTRAINT "EmailOtp_attempts_check" CHECK (attempts >= 0 AND attempts <= max_attempts);

-- 2. Secret Encryption Columns (Users & Employee)
ALTER TABLE public."Users"
    ADD COLUMN IF NOT EXISTS totp_secret_enc text,
    ADD COLUMN IF NOT EXISTS google_access_token_enc text,
    ADD COLUMN IF NOT EXISTS google_refresh_token_enc text,
    ADD COLUMN IF NOT EXISTS totp_last_verified_step bigint,
    ADD COLUMN IF NOT EXISTS totp_attempts integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS totp_locked_until timestamp with time zone;

ALTER TABLE public."Employee"
    ADD COLUMN IF NOT EXISTS organization_id uuid,
    ADD COLUMN IF NOT EXISTS google_access_token_enc text,
    ADD COLUMN IF NOT EXISTS google_refresh_token_enc text;

-- 3. Backfill Employee organization_id from Users where Users has organization_id
UPDATE public."Employee" e
SET organization_id = u.organization_id
FROM public."Users" u
WHERE u.id = e.user_id
  AND e.organization_id IS NULL
  AND u.organization_id IS NOT NULL;

-- 4. Non-Partial Unique Constraint on Employee (PostgreSQL FK compatible)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Employee_id_org_id_key'
    ) THEN
        ALTER TABLE public."Employee"
            ADD CONSTRAINT "Employee_id_org_id_key" UNIQUE (id, organization_id);
    END IF;
END $$;

-- 5. Composite Foreign Key on Appointments (Added NOT VALID to prevent full-table freeze)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Appointments_employee_org_fkey'
    ) THEN
        ALTER TABLE public."Appointments"
            ADD CONSTRAINT "Appointments_employee_org_fkey"
            FOREIGN KEY (employee_id, organization_id)
            REFERENCES public."Employee" (id, organization_id)
            NOT VALID;
    END IF;
END $$;

-- 6. Appointment Check Constraints (NULL-safe & Workflow-Verified)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_appointment_checkin_checkout_order') THEN
        ALTER TABLE public."Appointments"
            ADD CONSTRAINT chk_appointment_checkin_checkout_order
            CHECK (
                (check_out IS NULL) OR
                (check_in IS NOT NULL AND check_out >= check_in)
            ) NOT VALID;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_appointment_approve_reject_conflict') THEN
        ALTER TABLE public."Appointments"
            ADD CONSTRAINT chk_appointment_approve_reject_conflict
            CHECK (NOT (COALESCE(is_approve, false) = true AND COALESCE(is_rejected, false) = true))
            NOT VALID;
    END IF;
END $$;

-- 7. FileAssets Metadata Table (Accurate Byte-Based Storage Quotas)
CREATE TABLE IF NOT EXISTS public."FileAssets" (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public."Organizations"(id) ON DELETE CASCADE,
    entity_type character varying(50) NOT NULL, -- e.g. 'visitor_photo'
    entity_id uuid,
    storage_key text NOT NULL UNIQUE,          -- Relative storage path
    file_size_bytes bigint NOT NULL CHECK (file_size_bytes >= 0),
    mime_type character varying(100),
    is_deleted boolean DEFAULT false NOT NULL,
    deleted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- 8. Audit immutability. The application role receives only SELECT/INSERT.
-- Retention is a narrowly scoped SECURITY DEFINER operation on a dedicated
-- NOLOGIN capability role. The production workflow runs this SQL through its
-- protected DBA connection; local/non-superuser migration logins must be
-- members of visitmi_audit_owner. No caller-controlled session setting is used.
DO $$
DECLARE
    v_is_privileged boolean;
    v_is_superuser boolean;
BEGIN
    SELECT rolsuper,
           rolcreatedb OR rolcreaterole OR rolbypassrls
    INTO v_is_superuser, v_is_privileged
    FROM pg_roles
    WHERE rolname = session_user;
    IF COALESCE(v_is_privileged, true) AND NOT COALESCE(v_is_superuser, false) THEN
        RAISE EXCEPTION 'Migration login has unsupported elevated database privileges';
    END IF;
    IF NOT COALESCE(v_is_superuser, false)
       AND NOT pg_has_role(session_user, 'visitmi_audit_owner', 'MEMBER') THEN
        RAISE EXCEPTION 'Migration role must be a member of visitmi_audit_owner';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'visitmi_audit_owner' AND NOT rolcanlogin) THEN
        RAISE EXCEPTION 'Provision visitmi_audit_owner as a NOLOGIN database role before this migration';
    END IF;
    IF NOT has_schema_privilege('visitmi_audit_owner', 'public', 'CREATE') THEN
        RAISE EXCEPTION 'Grant visitmi_audit_owner CREATE on the public schema before this migration';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'visitmi_app' AND NOT rolcanlogin) THEN
        RAISE EXCEPTION 'Provision visitmi_app as a NOLOGIN database role before this migration';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'visitmi_audit_maintenance' AND NOT rolcanlogin) THEN
        RAISE EXCEPTION 'Provision visitmi_audit_maintenance as a NOLOGIN database role before this migration';
    END IF;
END $$;

ALTER TABLE public."Audits" OWNER TO visitmi_audit_owner;
REVOKE ALL ON public."Audits" FROM PUBLIC;
DO $$
DECLARE
    v_grantee text;
    v_owner_oid oid;
BEGIN
    SELECT relowner INTO v_owner_oid
    FROM pg_class WHERE oid = 'public."Audits"'::regclass;
    FOR v_grantee IN
        SELECT DISTINCT CASE WHEN acl.grantee = 0 THEN 'PUBLIC' ELSE acl.grantee::regrole::text END
        FROM pg_class relation
        CROSS JOIN LATERAL aclexplode(COALESCE(relation.relacl, acldefault('r', relation.relowner))) acl
        WHERE relation.oid = 'public."Audits"'::regclass
          AND acl.privilege_type IN ('UPDATE', 'DELETE', 'TRUNCATE')
          AND acl.grantee <> v_owner_oid
    LOOP
        IF v_grantee = 'PUBLIC' THEN
            REVOKE UPDATE, DELETE, TRUNCATE ON public."Audits" FROM PUBLIC;
        ELSE
            EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON public."Audits" FROM %I', v_grantee);
        END IF;
    END LOOP;
END $$;
GRANT SELECT, INSERT ON public."Audits" TO visitmi_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."Audits" FROM visitmi_app;

CREATE OR REPLACE FUNCTION public._visitmi_prevent_audit_tampering()
RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF current_user <> pg_get_userbyid((SELECT relowner FROM pg_class WHERE oid = TG_RELID)) THEN
        RAISE EXCEPTION 'Audit history is append-only; use the approved retention operation';
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        RETURN NEW;
    END IF;
    RETURN NULL;
END;
$$;
ALTER FUNCTION public._visitmi_prevent_audit_tampering() OWNER TO visitmi_audit_owner;

DROP TRIGGER IF EXISTS "trg_audit_immutable" ON public."Audits";
CREATE TRIGGER "trg_audit_immutable"
    BEFORE UPDATE OR DELETE ON public."Audits"
    FOR EACH ROW EXECUTE FUNCTION public._visitmi_prevent_audit_tampering();

CREATE OR REPLACE FUNCTION public.visitmi_prune_audits()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_deleted bigint;
BEGIN
    DELETE FROM public."Audits"
    WHERE created_at < now() - interval '365 days';
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$$;
ALTER FUNCTION public.visitmi_prune_audits() OWNER TO visitmi_audit_owner;
REVOKE ALL ON FUNCTION public.visitmi_prune_audits() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.visitmi_prune_audits() TO visitmi_audit_maintenance;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('001-security-hardening-v1')
ON CONFLICT (id) DO NOTHING;

-- Build new purpose-aware index in migration 002 before retiring the old one.
-- Concurrent DDL is intentionally kept out of this transaction.

COMMIT;
