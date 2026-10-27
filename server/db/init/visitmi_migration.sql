-- Idempotent migration: bring any existing VisitMi DB in line with visitmi.sql
-- Safe to re-run on every deploy. Does NOT wipe data.
-- Constraint / table / column names match visitmi.sql exactly.

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;

CREATE TABLE IF NOT EXISTS public."SchemaMigrations" (
    id text PRIMARY KEY,
    applied_at timestamp with time zone NOT NULL DEFAULT now()
);

-- ── Helpers ──────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public._visitmi_ensure_pk(p_table regclass, p_name text)
RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_existing text;
BEGIN
  SELECT c.conname INTO v_existing
  FROM pg_constraint c
  WHERE c.conrelid = p_table AND c.contype = 'p'
  LIMIT 1;

  IF v_existing IS NULL THEN
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I PRIMARY KEY (id)', p_table, p_name);
  ELSIF v_existing IS DISTINCT FROM p_name THEN
    EXECUTE format('ALTER TABLE %s RENAME CONSTRAINT %I TO %I', p_table, v_existing, p_name);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public._visitmi_ensure_unique(p_table regclass, p_name text, p_column text)
RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_attnum int;
  v_existing text;
BEGIN
  SELECT a.attnum INTO v_attnum
  FROM pg_attribute a
  WHERE a.attrelid = p_table AND a.attname = p_column AND NOT a.attisdropped;

  IF v_attnum IS NULL THEN
    RETURN;
  END IF;

  SELECT c.conname INTO v_existing
  FROM pg_constraint c
  WHERE c.conrelid = p_table AND c.contype = 'u' AND c.conkey = ARRAY[v_attnum]::smallint[]
  LIMIT 1;

  IF v_existing IS NULL THEN
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I UNIQUE (%I)', p_table, p_name, p_column);
  ELSIF v_existing IS DISTINCT FROM p_name THEN
    EXECUTE format('ALTER TABLE %s RENAME CONSTRAINT %I TO %I', p_table, v_existing, p_name);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public._visitmi_ensure_fk(
  p_table regclass, p_name text, p_column text, p_ref regclass
)
RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_existing text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = p_name) THEN
    RETURN;
  END IF;

  SELECT c.conname INTO v_existing
  FROM pg_constraint c
  JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
  WHERE c.conrelid = p_table
    AND c.contype = 'f'
    AND a.attname = p_column
    AND NOT a.attisdropped
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    IF v_existing IS DISTINCT FROM p_name THEN
      EXECUTE format('ALTER TABLE %s RENAME CONSTRAINT %I TO %I', p_table, v_existing, p_name);
    END IF;
    RETURN;
  END IF;

  EXECUTE format(
    'ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %s(id)',
    p_table, p_name, p_column, p_ref
  );
END;
$$;

-- ── Enums (exact values from visitmi.sql) ────────────────────────────────────

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'audit_type') THEN
    CREATE TYPE public.audit_type AS ENUM (
      'signin', 'signin_failed', 'logout', 'checkin', 'checkin_approval',
      'checkin_reject', 'checkout', 'preschedule', 'add_employee', 'update_employee',
      'delete_employee', 'employee_bulk_import', 'update_profile', 'change_password',
      'failed_update_profile', 'change_password_failed', 'checkin_approval_failed',
      'preschedule_failed', 'checkout_failed'
    );
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'role_types') THEN
    CREATE TYPE public.role_types AS ENUM (
      'employee', 'visitor', 'receptionist', 'super_admin', 'user', 'admin'
    );
  ELSE
    BEGIN ALTER TYPE public.role_types ADD VALUE IF NOT EXISTS 'employee'; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER TYPE public.role_types ADD VALUE IF NOT EXISTS 'visitor'; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER TYPE public.role_types ADD VALUE IF NOT EXISTS 'receptionist'; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER TYPE public.role_types ADD VALUE IF NOT EXISTS 'super_admin'; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER TYPE public.role_types ADD VALUE IF NOT EXISTS 'user'; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER TYPE public.role_types ADD VALUE IF NOT EXISTS 'admin'; EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END$$;

-- ── Tables (CREATE IF NOT EXISTS + ADD COLUMN IF NOT EXISTS) ─────────────────

CREATE TABLE IF NOT EXISTS public."Plans" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(100),
    type character varying(50),
    no_of_users integer,
    no_of_admins integer,
    no_of_visitors integer,
    storage_gb integer,
    features jsonb,
    description text,
    support character varying(100),
    price numeric(10,2),
    list_price numeric(10,2),
    billing_interval character varying(20) DEFAULT 'month' NOT NULL,
    trial_days integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    is_active boolean DEFAULT true NOT NULL
);
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS name character varying(100);
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS type character varying(50);
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS no_of_users integer;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS no_of_admins integer;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS no_of_visitors integer;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS storage_gb integer;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS features jsonb;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS support character varying(100);
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS price numeric(10,2);
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS list_price numeric(10,2);
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS billing_interval character varying(20) DEFAULT 'month' NOT NULL;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS trial_days integer DEFAULT 0 NOT NULL;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS is_public boolean DEFAULT true NOT NULL;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT now();
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true NOT NULL;

CREATE TABLE IF NOT EXISTS public."Organizations" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    plan_id uuid,
    name character varying(255),
    contact_person character varying(255),
    phone character varying(20),
    email character varying(255),
    gstin character varying(50),
    address text,
    city character varying(100),
    state character varying(100),
    country character varying(100),
    pincode character varying(10),
    is_active boolean DEFAULT true,
    org_admin_id uuid,
    slug character varying(200),
    storage_used double precision DEFAULT 0 NOT NULL
);
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT now();
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT now();
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS plan_id uuid;
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS name character varying(255);
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS contact_person character varying(255);
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS phone character varying(20);
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS email character varying(255);
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS gstin character varying(50);
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS city character varying(100);
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS state character varying(100);
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS country character varying(100);
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS pincode character varying(10);
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS org_admin_id uuid;
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS slug character varying(200);
ALTER TABLE public."Organizations" ADD COLUMN IF NOT EXISTS storage_used double precision DEFAULT 0 NOT NULL;

-- Every tenant needs a stable, unambiguous public URL key.
UPDATE public."Organizations"
SET slug = COALESCE(
    NULLIF(
        REGEXP_REPLACE(
            REGEXP_REPLACE(LOWER(BTRIM(slug)), '[^a-z0-9]+', '-', 'g'),
            '(^-+|-+$)', '', 'g'
        ),
        ''
    ),
    'org-' || LEFT(id::text, 8)
)
WHERE slug IS DISTINCT FROM COALESCE(
    NULLIF(
        REGEXP_REPLACE(
            REGEXP_REPLACE(LOWER(BTRIM(slug)), '[^a-z0-9]+', '-', 'g'),
            '(^-+|-+$)', '', 'g'
        ),
        ''
    ),
    'org-' || LEFT(id::text, 8)
);

WITH ranked_slugs AS (
    SELECT id, slug,
           ROW_NUMBER() OVER (PARTITION BY LOWER(BTRIM(slug)) ORDER BY created_at NULLS LAST, id) AS duplicate_number
    FROM public."Organizations"
)
UPDATE public."Organizations" organization
SET slug = LEFT(ranked_slugs.slug, 160) || '-' || organization.id::text
FROM ranked_slugs
WHERE ranked_slugs.id = organization.id
  AND ranked_slugs.duplicate_number > 1;

CREATE UNIQUE INDEX IF NOT EXISTS "Organizations_slug_lower_key"
    ON public."Organizations" (LOWER(BTRIM(slug)))
    WHERE slug IS NOT NULL AND BTRIM(slug) <> '';

CREATE TABLE IF NOT EXISTS public."Users" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    first_name character varying(255),
    last_name character varying(255),
    email character varying(255),
    phone bigint,
    role public.role_types,
    password character varying(255),
    last_login timestamp with time zone,
    birth_date date,
    fcm_token character varying(255),
    google_access_token text,
    google_refresh_token text,
    google_token_expiry bigint,
    google_calendar_connected boolean DEFAULT false,
    organization_id uuid,
    address text,
    city character varying(100),
    state character varying(100),
    country character varying(100),
    pincode character varying(20),
    totp_secret text,
    is_2fa_enabled boolean DEFAULT false,
    is_otp_authentication_email boolean DEFAULT false NOT NULL,
    profile_image text,
    is_active boolean DEFAULT true NOT NULL,
    is_verified boolean DEFAULT false NOT NULL
);
ALTER TABLE public."Users" DROP CONSTRAINT IF EXISTS "Users_phone_key";
DROP INDEX IF EXISTS public."Users_phone_key";
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS organization_id uuid;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS city character varying(100);
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS state character varying(100);
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS country character varying(100);
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS pincode character varying(20);
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS totp_secret text;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS is_2fa_enabled boolean DEFAULT false;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS is_otp_authentication_email boolean DEFAULT false NOT NULL;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS profile_image text;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true NOT NULL;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS is_verified boolean DEFAULT false NOT NULL;

-- Login emails are global identities. Normalize clean data and enforce
-- case-insensitive uniqueness without deleting ambiguous legacy accounts.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM public."Users"
        WHERE email IS NOT NULL
        GROUP BY LOWER(BTRIM(email))
        HAVING COUNT(*) > 1
    ) THEN
        CREATE INDEX IF NOT EXISTS "Users_email_lower_idx"
            ON public."Users" (LOWER(BTRIM(email))) WHERE email IS NOT NULL;
        RAISE NOTICE 'Ambiguous case-insensitive user emails exist; uniqueness deferred until account reconciliation.';
    ELSE
        UPDATE public."Users"
        SET email = LOWER(BTRIM(email))
        WHERE email IS NOT NULL AND email <> LOWER(BTRIM(email));
        DROP INDEX IF EXISTS public."Users_email_lower_idx";
        CREATE UNIQUE INDEX IF NOT EXISTS "Users_email_lower_key"
            ON public."Users" (LOWER(BTRIM(email))) WHERE email IS NOT NULL;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS public."Departments" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    name character varying(255),
    organization_id uuid
);
ALTER TABLE public."Departments" ADD COLUMN IF NOT EXISTS organization_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS "Departments_organization_name_key"
    ON public."Departments" (organization_id, LOWER(name))
    WHERE organization_id IS NOT NULL AND name IS NOT NULL;

CREATE TABLE IF NOT EXISTS public."Employee" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    "position" character varying(255),
    department uuid,
    user_id uuid,
    company character varying(255),
    google_access_token text,
    google_refresh_token text,
    google_token_expiry bigint,
    google_calendar_connected boolean DEFAULT false
);

CREATE TABLE IF NOT EXISTS public."Receptionist" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id uuid
);

CREATE TABLE IF NOT EXISTS public."Visitors" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    is_laptop boolean DEFAULT false,
    laptop_make character varying(255),
    laptop_model character varying(255),
    laptop_serial_no character varying(255),
    is_vehicle boolean DEFAULT false,
    vehicle_no character varying(255),
    pass_id character varying(255),
    "position" character varying(255),
    company character varying(255),
    user_id uuid,
    photo text
);
ALTER TABLE public."Visitors" ADD COLUMN IF NOT EXISTS organization_id uuid;
ALTER TABLE public."Visitors" ADD COLUMN IF NOT EXISTS first_name character varying(255);
ALTER TABLE public."Visitors" ADD COLUMN IF NOT EXISTS last_name character varying(255);
ALTER TABLE public."Visitors" ADD COLUMN IF NOT EXISTS email character varying(255);
ALTER TABLE public."Visitors" ADD COLUMN IF NOT EXISTS phone character varying(255);

CREATE TABLE IF NOT EXISTS public."Appointments" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    employee_id uuid,
    visitor_id uuid,
    organization_id uuid,
    check_in timestamp with time zone,
    check_out timestamp with time zone,
    date_time timestamp with time zone,
    is_preschedule boolean DEFAULT false,
    is_approve boolean DEFAULT false,
    is_laptop boolean DEFAULT false,
    make character varying(255),
    model character varying(255),
    serial_no character varying(255),
    is_vehicle boolean,
    vehicle_no character varying(255),
    pass_id character varying(255),
    visitor_company character varying(255),
    visitor_position character varying(255),
    is_rejected boolean DEFAULT false,
    visitor_img text,
    purpose character varying(255),
    other_person_name character varying(255),
    other_department character varying(255),
    other_person_phone character varying(50),
    other_person_email character varying(255),
    schedule_by uuid,
    approved_by uuid,
    checkout_by uuid
);
ALTER TABLE public."Appointments" ADD COLUMN IF NOT EXISTS organization_id uuid;
ALTER TABLE public."Appointments" ADD COLUMN IF NOT EXISTS other_person_name character varying(255);
ALTER TABLE public."Appointments" ADD COLUMN IF NOT EXISTS other_department character varying(255);
ALTER TABLE public."Appointments" ADD COLUMN IF NOT EXISTS other_person_phone character varying(50);
ALTER TABLE public."Appointments" ADD COLUMN IF NOT EXISTS other_person_email character varying(255);

-- Recover the tenant boundary for older appointments before splitting shared
-- visitor records or adding tenant-aware constraints.
UPDATE public."Appointments" a
SET organization_id = COALESCE(
    (SELECT u.organization_id
     FROM public."Employee" e JOIN public."Users" u ON u.id = e.user_id
     WHERE e.id = a.employee_id),
    (SELECT u.organization_id FROM public."Users" u WHERE u.id = a.schedule_by),
    (SELECT u.organization_id FROM public."Users" u WHERE u.id = a.approved_by),
    (SELECT u.organization_id FROM public."Users" u WHERE u.id = a.checkout_by),
    (SELECT v.organization_id FROM public."Visitors" v WHERE v.id = a.visitor_id)
)
WHERE a.organization_id IS NULL;

-- Store visitor contact details on tenant-local visitor records. Existing
-- shared rows are copied per organization and each appointment is relinked.
UPDATE public."Visitors" v
SET first_name = COALESCE(v.first_name, u.first_name),
    last_name = COALESCE(v.last_name, u.last_name),
    email = COALESCE(v.email, u.email),
    phone = COALESCE(v.phone, u.phone::text)
FROM public."Users" u
WHERE u.id = v.user_id;

DO $$
DECLARE
    visitor_row record;
    target_org uuid;
    visitor_copy_id uuid;
    primary_org uuid;
BEGIN
    FOR visitor_row IN
        SELECT v.id AS visitor_id,
               v.organization_id AS existing_org_id,
               array_agg(DISTINCT a.organization_id ORDER BY a.organization_id) AS organization_ids
        FROM public."Visitors" v
        JOIN public."Appointments" a ON a.visitor_id = v.id
        WHERE a.organization_id IS NOT NULL
        GROUP BY v.id, v.organization_id
        HAVING v.organization_id IS NULL
            OR COUNT(DISTINCT a.organization_id) > 1
            OR BOOL_OR(a.organization_id <> v.organization_id)
    LOOP
        primary_org := CASE
            WHEN visitor_row.existing_org_id = ANY(visitor_row.organization_ids)
                THEN visitor_row.existing_org_id
            ELSE visitor_row.organization_ids[1]
        END;

        UPDATE public."Visitors"
        SET organization_id = primary_org
        WHERE id = visitor_row.visitor_id;

        FOREACH target_org IN ARRAY visitor_row.organization_ids
        LOOP
            IF target_org = primary_org THEN
                CONTINUE;
            END IF;

            INSERT INTO public."Visitors" (
                created_at, is_laptop, laptop_make, laptop_model, laptop_serial_no,
                is_vehicle, vehicle_no, pass_id, "position", company, user_id,
                organization_id, first_name, last_name, email, phone, photo
            )
            SELECT created_at, is_laptop, laptop_make, laptop_model, laptop_serial_no,
                   is_vehicle, vehicle_no, pass_id, "position", company, user_id,
                   target_org, first_name, last_name, email, phone, photo
            FROM public."Visitors"
            WHERE id = visitor_row.visitor_id
            RETURNING id INTO visitor_copy_id;

            UPDATE public."Appointments"
            SET visitor_id = visitor_copy_id
            WHERE visitor_id = visitor_row.visitor_id
              AND organization_id = target_org;
        END LOOP;
    END LOOP;
END $$;

UPDATE public."Visitors" v
SET organization_id = (
    SELECT MIN(a.organization_id::text)::uuid
    FROM public."Appointments" a
    WHERE a.visitor_id = v.id AND a.organization_id IS NOT NULL
)
WHERE v.organization_id IS NULL
  AND (SELECT COUNT(DISTINCT a.organization_id)
       FROM public."Appointments" a
       WHERE a.visitor_id = v.id AND a.organization_id IS NOT NULL) = 1;

-- A visitor profile without an appointment can be safely linked to its legacy
-- user tenant; a profile referenced by tenantless appointments stays unscoped.
UPDATE public."Visitors" v
SET organization_id = u.organization_id
FROM public."Users" u
WHERE v.organization_id IS NULL
  AND v.user_id = u.id
  AND NOT EXISTS (
      SELECT 1 FROM public."Appointments" a
      WHERE a.visitor_id = v.id AND a.organization_id IS NOT NULL
  );

-- Preserve legacy duplicates rather than deleting profiles/history. Enforce
-- scoped uniqueness on clean data; defer it safely if legacy duplicates exist.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public."Visitors"
        WHERE organization_id IS NOT NULL AND email IS NOT NULL
        GROUP BY organization_id, LOWER(email)
        HAVING COUNT(*) > 1
    ) THEN
        IF to_regclass('public."Visitors_organization_email_key"') IS NULL THEN
            CREATE UNIQUE INDEX "Visitors_organization_email_key"
                ON public."Visitors" (organization_id, lower(email))
                WHERE organization_id IS NOT NULL AND email IS NOT NULL;
        END IF;
    ELSE
        RAISE NOTICE 'Legacy duplicate visitor profiles exist; scoped uniqueness deferred until reconciliation.';
        IF to_regclass('public."Visitors_organization_email_key"') IS NOT NULL THEN
            DROP INDEX public."Visitors_organization_email_key";
        END IF;
        CREATE INDEX IF NOT EXISTS "Visitors_organization_email_idx"
            ON public."Visitors" (organization_id, lower(email))
            WHERE organization_id IS NOT NULL AND email IS NOT NULL;
    END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS "Visitors_id_organization_id_key"
    ON public."Visitors" (id, organization_id);
CREATE INDEX IF NOT EXISTS "Appointments_organization_date_idx"
    ON public."Appointments" (organization_id, date_time DESC);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'appointments_visitor_tenant_fkey'
    ) THEN
        ALTER TABLE public."Appointments"
            ADD CONSTRAINT appointments_visitor_tenant_fkey
            FOREIGN KEY (visitor_id, organization_id)
            REFERENCES public."Visitors" (id, organization_id)
            NOT VALID;
    END IF;
END $$;
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public."Appointments" a
        LEFT JOIN public."Visitors" v
          ON v.id = a.visitor_id AND v.organization_id = a.organization_id
        WHERE a.visitor_id IS NOT NULL AND a.organization_id IS NOT NULL AND v.id IS NULL
    ) THEN
        ALTER TABLE public."Appointments" VALIDATE CONSTRAINT appointments_visitor_tenant_fkey;
    ELSE
        RAISE NOTICE 'Tenant visitor constraint remains NOT VALID because legacy appointments require reconciliation.';
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS public."Notifications" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id uuid,
    message text,
    organization_id uuid
);
ALTER TABLE public."Notifications" ADD COLUMN IF NOT EXISTS organization_id uuid;

CREATE TABLE IF NOT EXISTS public."Audits" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    ip_address character varying(255),
    audit_record json,
    action public.audit_type,
    organization_id uuid
);
ALTER TABLE public."Audits" ADD COLUMN IF NOT EXISTS organization_id uuid;

-- Legacy table rename: email_otp -> EmailOtp
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'email_otp'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'EmailOtp'
  ) THEN
    ALTER TABLE public.email_otp RENAME TO "EmailOtp";
  END IF;
END$$;

CREATE TABLE IF NOT EXISTS public."EmailOtp" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    email character varying(255),
    expires_at timestamp with time zone,
    otp bigint,
    organization_id uuid
);
ALTER TABLE public."EmailOtp" ADD COLUMN IF NOT EXISTS organization_id uuid;
ALTER TABLE public."EmailOtp" DROP CONSTRAINT IF EXISTS "EmailOtp_email_key";
ALTER TABLE public."EmailOtp" DROP CONSTRAINT IF EXISTS "EmailOtp_global_email_key";
DROP INDEX IF EXISTS public."EmailOtp_email_key";
DROP INDEX IF EXISTS public."EmailOtp_global_email_key";
-- Preserve outstanding codes during schema migration; security migration 001
-- expires legacy plaintext codes after adding the hashed/purpose-scoped model.
CREATE UNIQUE INDEX IF NOT EXISTS "EmailOtp_email_organization_key"
    ON public."EmailOtp" (
      email,
      (COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid))
    );

-- ── Primary keys (exact names from visitmi.sql) ──────────────────────────────

SELECT public._visitmi_ensure_pk('public."Plans"'::regclass, 'Plans_pkey');
SELECT public._visitmi_ensure_pk('public."Organizations"'::regclass, 'Organizations_pkey');
SELECT public._visitmi_ensure_pk('public."Users"'::regclass, 'Users_pkey');
SELECT public._visitmi_ensure_pk('public."Departments"'::regclass, 'Departments_pkey');
SELECT public._visitmi_ensure_pk('public."Employee"'::regclass, 'Employee_pkey');
SELECT public._visitmi_ensure_pk('public."Receptionist"'::regclass, 'Receptionist_pkey');
SELECT public._visitmi_ensure_pk('public."Visitors"'::regclass, 'Visitors_pkey');
SELECT public._visitmi_ensure_pk('public."Appointments"'::regclass, 'Appointments_pkey');
SELECT public._visitmi_ensure_pk('public."Notifications"'::regclass, 'Notifications_pkey');
SELECT public._visitmi_ensure_pk('public."Audits"'::regclass, 'Audits_pkey');
SELECT public._visitmi_ensure_pk('public."EmailOtp"'::regclass, 'EmailOtp_pkey');

-- ── Unique constraints (exact names from visitmi.sql) ────────────────────────

-- Legacy imports may contain exact duplicate account emails when the old
-- unique constraint was removed manually. Keep migration deployable in that
-- case and report the reconciliation requirement instead of failing halfway.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM public."Users"
        WHERE email IS NOT NULL
        GROUP BY email
        HAVING COUNT(*) > 1
    ) THEN
        RAISE NOTICE 'Duplicate exact account emails exist; Users_email_key deferred until account reconciliation.';
    ELSE
        PERFORM public._visitmi_ensure_unique('public."Users"'::regclass, 'Users_email_key', 'email');
    END IF;
END $$;
SELECT public._visitmi_ensure_unique('public."Users"'::regclass, 'Users_fcm_token_key', 'fcm_token');
SELECT public._visitmi_ensure_unique('public."Users"'::regclass, 'Users_google_access_token_key', 'google_access_token');
SELECT public._visitmi_ensure_unique('public."Users"'::regclass, 'Users_google_refresh_token_key', 'google_refresh_token');
SELECT public._visitmi_ensure_unique('public."Employee"'::regclass, 'Employee_google_access_token_key', 'google_access_token');
SELECT public._visitmi_ensure_unique('public."Employee"'::regclass, 'Employee_google_refresh_token_key', 'google_refresh_token');

-- ── Foreign keys (exact names from visitmi.sql) ──────────────────────────────

SELECT public._visitmi_ensure_fk('public."Organizations"'::regclass, 'Organizations_plan_id_fkey', 'plan_id', 'public."Plans"'::regclass);
SELECT public._visitmi_ensure_fk('public."Organizations"'::regclass, 'org_admin', 'org_admin_id', 'public."Users"'::regclass);
SELECT public._visitmi_ensure_fk('public."Users"'::regclass, 'fk_user_org', 'organization_id', 'public."Organizations"'::regclass);
SELECT public._visitmi_ensure_fk('public."Visitors"'::regclass, 'fk_visitor_org', 'organization_id', 'public."Organizations"'::regclass);
SELECT public._visitmi_ensure_fk('public."Departments"'::regclass, 'fk_department_org', 'organization_id', 'public."Organizations"'::regclass);
SELECT public._visitmi_ensure_fk('public."Notifications"'::regclass, 'fk_notification_org', 'organization_id', 'public."Organizations"'::regclass);
SELECT public._visitmi_ensure_fk('public."Notifications"'::regclass, 'notifications_user_id_fkey', 'user_id', 'public."Users"'::regclass);
SELECT public._visitmi_ensure_fk('public."Audits"'::regclass, 'fk_audit_org', 'organization_id', 'public."Organizations"'::regclass);
SELECT public._visitmi_ensure_fk('public."EmailOtp"'::regclass, 'fk_otp_org', 'organization_id', 'public."Organizations"'::regclass);
SELECT public._visitmi_ensure_fk('public."Employee"'::regclass, 'employee_department_fkey', 'department', 'public."Departments"'::regclass);
SELECT public._visitmi_ensure_fk('public."Employee"'::regclass, 'employee_user_id_fkey', 'user_id', 'public."Users"'::regclass);
SELECT public._visitmi_ensure_fk('public."Receptionist"'::regclass, 'receptionist_user_id_fkey', 'user_id', 'public."Users"'::regclass);
SELECT public._visitmi_ensure_fk('public."Visitors"'::regclass, 'visitors_user_id_fkey', 'user_id', 'public."Users"'::regclass);
SELECT public._visitmi_ensure_fk('public."Appointments"'::regclass, 'appointments_employee_id_fkey', 'employee_id', 'public."Employee"'::regclass);
SELECT public._visitmi_ensure_fk('public."Appointments"'::regclass, 'appointments_visitor_id_fkey', 'visitor_id', 'public."Visitors"'::regclass);
SELECT public._visitmi_ensure_fk('public."Appointments"'::regclass, 'appointments_schedule_by_fkey', 'schedule_by', 'public."Users"'::regclass);
SELECT public._visitmi_ensure_fk('public."Appointments"'::regclass, 'appointments_approved_by_fkey', 'approved_by', 'public."Users"'::regclass);
SELECT public._visitmi_ensure_fk('public."Appointments"'::regclass, 'appointments_checkout_by_fkey', 'checkout_by', 'public."Users"'::regclass);
SELECT public._visitmi_ensure_fk('public."Appointments"'::regclass, 'fk_appointment_org', 'organization_id', 'public."Organizations"'::regclass);

-- ── Seed Plans (exact rows from visitmi.sql) ─────────────────────────────────

INSERT INTO public."Plans" (
    id, name, type, no_of_users, no_of_admins, no_of_visitors, storage_gb,
    features, description, support, price, list_price, billing_interval, trial_days,
    created_at, is_active
) VALUES
(
    'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    'Basic', 'basic', 5, 1, 1000, NULL,
    '{"walk_in_check_in": true, "pre_schedule_check_in": true, "email_notifications": true, "basic_visitor_reports": true, "role_based_access": true, "mfa_security": true}'::jsonb,
    'Experience Visit MI firsthand with essential visitor management features before choosing the right plan for your organization.',
    '48/hrs Support', 999.00, 1499.00, 'month', 30, now(), true
),
(
    '298cca35-bfbb-4e3f-8024-d1367f8b0937',
    'Business', 'business', 25, 5, 5000, NULL,
    '{"walk_in_check_in": true, "pre_schedule_check_in": true, "email_notifications": true, "basic_visitor_reports": true, "audit_logs": true, "role_based_access": true, "mfa_security": true, "smart_reports": true, "live_chat": true}'::jsonb,
    'Advanced modules for growing organizations that need enhanced security, automation, and operational control.',
    '24/hrs Support', 2499.00, NULL, 'month', 0,
    '2026-07-15 13:08:16.417675+05:30', true
),
(
    'b2c3d4e5-f6a7-8901-bcde-f12345678901',
    'Enterprise', 'enterprise', NULL, NULL, NULL, NULL,
    '{"walk_in_check_in": true, "pre_schedule_check_in": true, "email_notifications": true, "audit_logs": true, "role_based_access": true, "mfa_security": true, "smart_reports": true, "live_chat": true}'::jsonb,
    'A comprehensive, enterprise-grade solution with advanced integrations, analytics, customization, and maximum scalability.',
    '8/5 Dedicated Support', 4999.00, NULL, 'month', 0, now(), true
)
ON CONFLICT (id) DO NOTHING;

-- Add the default departments while preserving existing/custom department rows.
INSERT INTO public."Departments" (name, organization_id)
SELECT defaults.name, organization.id
FROM public."Organizations" organization
CROSS JOIN (VALUES
    ('HR'),
    ('Admin'),
    ('Sales'),
    ('Marketing'),
    ('IT'),
    ('Purchase / Procurement'),
    ('Services'),
    ('Logistics'),
    ('Accounts')
) AS defaults(name)
WHERE NOT EXISTS (
    SELECT 1
    FROM public."Departments" existing
    WHERE existing.organization_id = organization.id
      AND LOWER(existing.name) = LOWER(defaults.name)
);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('tenant-default-departments-v1')
ON CONFLICT (id) DO NOTHING;

-- ── Cleanup helpers ──────────────────────────────────────────────────────────

DROP FUNCTION IF EXISTS public._visitmi_ensure_pk(regclass, text);
DROP FUNCTION IF EXISTS public._visitmi_ensure_unique(regclass, text, text);
DROP FUNCTION IF EXISTS public._visitmi_ensure_fk(regclass, text, text, regclass);

COMMIT;
