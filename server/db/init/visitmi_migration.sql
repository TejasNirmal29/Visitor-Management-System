-- Idempotent upgrade: legacy VisitMi DB -> schema in visitmi.sql
-- Safe to run on every deploy.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;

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
    END IF;
END$$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'plan_type') THEN
        CREATE TYPE public.plan_type AS ENUM ('basic', 'business', 'enterprise');
    ELSE
        BEGIN ALTER TYPE public.plan_type ADD VALUE IF NOT EXISTS 'business'; EXCEPTION WHEN duplicate_object THEN NULL; END;
        BEGIN ALTER TYPE public.plan_type ADD VALUE IF NOT EXISTS 'enterprise'; EXCEPTION WHEN duplicate_object THEN NULL; END;
    END IF;
END$$;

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

ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS no_of_admins integer;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS support character varying(100);
ALTER TABLE public."Plans" ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public."Plans"'::regclass AND contype = 'p'
    ) THEN
        ALTER TABLE ONLY public."Plans" ADD CONSTRAINT "Plans_pkey" PRIMARY KEY (id);
    END IF;
END$$;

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

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public."Organizations"'::regclass AND contype = 'p'
    ) THEN
        ALTER TABLE ONLY public."Organizations" ADD CONSTRAINT "Organizations_pkey" PRIMARY KEY (id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Organizations_plan_id_fkey') THEN
        ALTER TABLE ONLY public."Organizations"
            ADD CONSTRAINT "Organizations_plan_id_fkey" FOREIGN KEY (plan_id) REFERENCES public."Plans"(id);
    END IF;
END$$;

ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS organization_id uuid;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS city character varying(100);
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS state character varying(100);
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS country character varying(100);
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS pincode character varying(20);
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS totp_secret text;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS is_2fa_enabled boolean DEFAULT false;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS profile_image text;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true NOT NULL;
ALTER TABLE public."Users" ADD COLUMN IF NOT EXISTS is_verified boolean DEFAULT false NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_user_org') THEN
        ALTER TABLE ONLY public."Users"
            ADD CONSTRAINT fk_user_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'org_admin') THEN
        ALTER TABLE ONLY public."Organizations"
            ADD CONSTRAINT org_admin FOREIGN KEY (org_admin_id) REFERENCES public."Users"(id);
    END IF;
END$$;

ALTER TABLE public."Departments" ADD COLUMN IF NOT EXISTS organization_id uuid;
ALTER TABLE public."Notifications" ADD COLUMN IF NOT EXISTS organization_id uuid;
ALTER TABLE public."Audits" ADD COLUMN IF NOT EXISTS organization_id uuid;
ALTER TABLE public."Appointments" ADD COLUMN IF NOT EXISTS organization_id uuid;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_department_org') THEN
        ALTER TABLE ONLY public."Departments"
            ADD CONSTRAINT fk_department_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_notification_org') THEN
        ALTER TABLE ONLY public."Notifications"
            ADD CONSTRAINT fk_notification_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_audit_org') THEN
        ALTER TABLE ONLY public."Audits"
            ADD CONSTRAINT fk_audit_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_appointment_org') THEN
        ALTER TABLE ONLY public."Appointments"
            ADD CONSTRAINT fk_appointment_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);
    END IF;
END$$;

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

DO $$
BEGIN
    -- Legacy rename keeps old names (email_otp_pkey / email_otp_email_key)
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public."EmailOtp"'::regclass AND contype = 'p'
    ) THEN
        ALTER TABLE ONLY public."EmailOtp" ADD CONSTRAINT "EmailOtp_pkey" PRIMARY KEY (id);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint c
        WHERE c.conrelid = 'public."EmailOtp"'::regclass
          AND c.contype = 'u'
          AND c.conkey = ARRAY[
            (SELECT attnum FROM pg_attribute
             WHERE attrelid = 'public."EmailOtp"'::regclass AND attname = 'email')
          ]
    ) THEN
        ALTER TABLE ONLY public."EmailOtp" ADD CONSTRAINT "EmailOtp_email_key" UNIQUE (email);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_otp_org') THEN
        ALTER TABLE ONLY public."EmailOtp"
            ADD CONSTRAINT fk_otp_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);
    END IF;
END$$;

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
    'Mid-tier plan with pre-scheduling and MFA.', '24/hrs Support', 2999.00, now(), true
),
(
    'b2c3d4e5-f6a7-8901-bcde-f12345678901',
    'Enterprise', 'enterprise', 100, 20, 50000, 500,
    '{"walk_in_check_in": true, "pre_schedule_check_in": true, "email_notifications": true, "audit_logs": true, "role_based_access": true, "mfa_security": true, "smart_reports": true}'::jsonb,
    'Full-featured plan for large organizations.', '8/5 Dedicated Support', 9999.00, now(), true
)
ON CONFLICT (id) DO NOTHING;
