-- Idempotent migration: bring any existing VisitMi DB in line with visitmi.sql
-- Safe to re-run on every deploy. Does NOT wipe data.
-- Constraint / table / column names match visitmi.sql exactly.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;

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
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'plan_type') THEN
    CREATE TYPE public.plan_type AS ENUM ('basic', 'business', 'enterprise');
  ELSE
    BEGIN ALTER TYPE public.plan_type ADD VALUE IF NOT EXISTS 'basic'; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER TYPE public.plan_type ADD VALUE IF NOT EXISTS 'business'; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER TYPE public.plan_type ADD VALUE IF NOT EXISTS 'enterprise'; EXCEPTION WHEN duplicate_object THEN NULL; END;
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
    type public.plan_type,
    no_of_users integer,
    no_of_admins integer,
    no_of_visitors integer,
    storage_gb integer,
    features jsonb,
    description text,
    support character varying(100),
    price numeric(10,2),
    created_at timestamp with time zone DEFAULT now(),
    is_active boolean DEFAULT true NOT NULL
);
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS name character varying(100);
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS type public.plan_type;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS no_of_users integer;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS no_of_admins integer;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS no_of_visitors integer;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS storage_gb integer;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS features jsonb;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS support character varying(100);
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS price numeric(10,2);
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

CREATE TABLE IF NOT EXISTS public."Departments" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    name character varying(255),
    organization_id uuid
);
ALTER TABLE public."Departments" ADD COLUMN IF NOT EXISTS organization_id uuid;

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

SELECT public._visitmi_ensure_unique('public."Users"'::regclass, 'Users_email_key', 'email');
SELECT public._visitmi_ensure_unique('public."Users"'::regclass, 'Users_fcm_token_key', 'fcm_token');
SELECT public._visitmi_ensure_unique('public."Users"'::regclass, 'Users_google_access_token_key', 'google_access_token');
SELECT public._visitmi_ensure_unique('public."Users"'::regclass, 'Users_google_refresh_token_key', 'google_refresh_token');
SELECT public._visitmi_ensure_unique('public."Users"'::regclass, 'Users_phone_key', 'phone');
SELECT public._visitmi_ensure_unique('public."Employee"'::regclass, 'Employee_google_access_token_key', 'google_access_token');
SELECT public._visitmi_ensure_unique('public."Employee"'::regclass, 'Employee_google_refresh_token_key', 'google_refresh_token');
SELECT public._visitmi_ensure_unique('public."EmailOtp"'::regclass, 'EmailOtp_email_key', 'email');

-- ── Foreign keys (exact names from visitmi.sql) ──────────────────────────────

SELECT public._visitmi_ensure_fk('public."Organizations"'::regclass, 'Organizations_plan_id_fkey', 'plan_id', 'public."Plans"'::regclass);
SELECT public._visitmi_ensure_fk('public."Organizations"'::regclass, 'org_admin', 'org_admin_id', 'public."Users"'::regclass);
SELECT public._visitmi_ensure_fk('public."Users"'::regclass, 'fk_user_org', 'organization_id', 'public."Organizations"'::regclass);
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
    features, description, support, price, created_at, is_active
) VALUES
(
    'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    'Basic', 'basic', 5, 1, 500, 10,
    '{"walk_in_check_in": true, "email_notifications": true, "audit_logs": true, "role_based_access": true}'::jsonb,
    'Entry plan with walk-in check-in only.', '48/hrs Support', 999.00, now(), true
),
(
    '298cca35-bfbb-4e3f-8024-d1367f8b0937',
    'Business', 'business', 25, 5, 10000, 60,
    '{"walk_in_check_in": true, "pre_schedule_check_in": true, "email_notifications": true, "audit_logs": true, "role_based_access": true, "mfa_security": true}'::jsonb,
    'Mid-tier plan with pre-scheduling and MFA.', '24/hrs Support', 2999.00,
    '2026-07-15 13:08:16.417675+05:30', true
),
(
    'b2c3d4e5-f6a7-8901-bcde-f12345678901',
    'Enterprise', 'enterprise', 100, 20, 50000, 500,
    '{"walk_in_check_in": true, "pre_schedule_check_in": true, "email_notifications": true, "audit_logs": true, "role_based_access": true, "mfa_security": true, "smart_reports": true}'::jsonb,
    'Full-featured plan for large organizations.', '8/5 Dedicated Support', 9999.00, now(), true
)
ON CONFLICT (id) DO NOTHING;

-- ── Replace legacy departments with the organization default set ────────────
-- Preserve IDs for departments that already match a default. Rename the legacy
-- Administrations entry to Admin when no Admin row exists for that organization.
UPDATE public."Departments" legacy
SET name = 'Admin'
WHERE LOWER(legacy.name) = 'administrations'
  AND NOT EXISTS (
      SELECT 1
      FROM public."Departments" current
      WHERE current.organization_id = legacy.organization_id
        AND LOWER(current.name) = 'admin'
  );

-- If an Admin row already exists, preserve employee records and point employees
-- at that row before removing the duplicate legacy department.
UPDATE public."Employee" employee
SET department = current.id
FROM public."Departments" legacy
JOIN public."Departments" current
  ON current.organization_id = legacy.organization_id
 AND LOWER(current.name) = 'admin'
WHERE LOWER(legacy.name) = 'administrations'
  AND employee.department = legacy.id;

DELETE FROM public."Departments" legacy
WHERE LOWER(legacy.name) = 'administrations'
  AND EXISTS (
      SELECT 1
      FROM public."Departments" current
      WHERE current.organization_id = legacy.organization_id
        AND LOWER(current.name) = 'admin'
  );

-- Normalize case/spelling and merge any duplicate default departments, keeping
-- the oldest row's UUID and updating employee references to that UUID.
UPDATE public."Departments" department
SET name = defaults.name
FROM (VALUES
    ('HR'), ('Admin'), ('Sales'), ('Marketing'), ('IT'),
    ('Purchase / Procurement'), ('Services'), ('Logistics'), ('Accounts')
) AS defaults(name)
WHERE LOWER(department.name) = LOWER(defaults.name);

WITH ranked_departments AS (
    SELECT id,
           FIRST_VALUE(id) OVER (
               PARTITION BY organization_id, LOWER(name)
               ORDER BY created_at, id
           ) AS keep_id,
           ROW_NUMBER() OVER (
               PARTITION BY organization_id, LOWER(name)
               ORDER BY created_at, id
           ) AS row_number
    FROM public."Departments"
)
UPDATE public."Employee" employee
SET department = ranked.keep_id
FROM ranked_departments ranked
WHERE ranked.row_number > 1
  AND employee.department = ranked.id;

WITH ranked_departments AS (
    SELECT id,
           ROW_NUMBER() OVER (
               PARTITION BY organization_id, LOWER(name)
               ORDER BY created_at, id
           ) AS row_number
    FROM public."Departments"
)
DELETE FROM public."Departments" department
USING ranked_departments ranked
WHERE ranked.row_number > 1
  AND department.id = ranked.id;

-- Obsolete departments are no longer part of the default set. Keep employees,
-- but clear their obsolete department assignment before deleting the rows.
UPDATE public."Employee" employee
SET department = NULL
WHERE employee.department IN (
    SELECT department.id
    FROM public."Departments" department
    WHERE LOWER(department.name) NOT IN (
        'hr', 'admin', 'sales', 'marketing', 'it',
        'purchase / procurement', 'services', 'logistics', 'accounts'
    )
);

DELETE FROM public."Departments" department
WHERE LOWER(department.name) NOT IN (
    'hr', 'admin', 'sales', 'marketing', 'it',
    'purchase / procurement', 'services', 'logistics', 'accounts'
);

-- Seed every existing organization, generating UUIDs for newly added rows.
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

-- ── Cleanup helpers ──────────────────────────────────────────────────────────

DROP FUNCTION IF EXISTS public._visitmi_ensure_pk(regclass, text);
DROP FUNCTION IF EXISTS public._visitmi_ensure_unique(regclass, text, text);
DROP FUNCTION IF EXISTS public._visitmi_ensure_fk(regclass, text, text, regclass);
