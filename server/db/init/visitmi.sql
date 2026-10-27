--
-- VisitMi PostgreSQL schema (fixed)
-- Includes all columns required by the current backend services.
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;

--
-- ENUM TYPES
--

CREATE TYPE public.audit_type AS ENUM (
    'signin',
    'signin_failed',
    'logout',
    'checkin',
    'checkin_approval',
    'checkin_reject',
    'checkout',
    'preschedule',
    'add_employee',
    'update_employee',
    'delete_employee',
    'employee_bulk_import',
    'update_profile',
    'change_password',
    'failed_update_profile',
    'change_password_failed',
    'checkin_approval_failed',
    'preschedule_failed',
    'checkout_failed',
    'gate_deleted'
);

CREATE TYPE public.role_types AS ENUM (
    'employee',
    'visitor',
    'receptionist',
    'super_admin',
    'user',
    'admin'
);

--
-- TABLE: Plans
--

CREATE TABLE public."Plans" (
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
    razorpay_plan_id character varying(100),
    is_public boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    is_active boolean DEFAULT true NOT NULL
);

--
-- TABLE: Organizations
--

CREATE TABLE public."Organizations" (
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
CREATE UNIQUE INDEX "Organizations_slug_lower_key"
    ON public."Organizations" (LOWER(BTRIM(slug)))
    WHERE slug IS NOT NULL AND BTRIM(slug) <> '';

--
-- TABLE: Users
--

CREATE TABLE public."Users" (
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

--
-- TABLE: Departments
--

CREATE TABLE public."Departments" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    name character varying(255),
    organization_id uuid
);
CREATE UNIQUE INDEX "Departments_organization_name_key"
    ON public."Departments" (organization_id, LOWER(name))
    WHERE organization_id IS NOT NULL AND name IS NOT NULL;

--
-- TABLE: Employee
--

CREATE TABLE public."Employee" (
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

--
-- TABLE: Receptionist
--

CREATE TABLE public."Receptionist" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id uuid
);

--
-- TABLE: Visitors
--

CREATE TABLE public."Visitors" (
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
    organization_id uuid,
    first_name character varying(255),
    last_name character varying(255),
    email character varying(255),
    phone character varying(255),
    photo text
);

--
-- TABLE: Appointments
--

CREATE TABLE public."Appointments" (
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

--
-- TABLE: Notifications
--

CREATE TABLE public."Notifications" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id uuid,
    message text,
    organization_id uuid
);

--
-- TABLE: Audits
--

CREATE TABLE public."Audits" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    ip_address character varying(255),
    audit_record json,
    action public.audit_type,
    organization_id uuid
);

--
-- TABLE: EmailOtp
--

CREATE TABLE public."EmailOtp" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    email character varying(255),
    expires_at timestamp with time zone,
    otp bigint,
    organization_id uuid
);

--
-- PRIMARY KEYS
--

ALTER TABLE ONLY public."Plans"
    ADD CONSTRAINT "Plans_pkey" PRIMARY KEY (id);

ALTER TABLE ONLY public."Organizations"
    ADD CONSTRAINT "Organizations_pkey" PRIMARY KEY (id);

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT "Users_pkey" PRIMARY KEY (id);

ALTER TABLE ONLY public."Departments"
    ADD CONSTRAINT "Departments_pkey" PRIMARY KEY (id);

ALTER TABLE ONLY public."Employee"
    ADD CONSTRAINT "Employee_pkey" PRIMARY KEY (id);

ALTER TABLE ONLY public."Receptionist"
    ADD CONSTRAINT "Receptionist_pkey" PRIMARY KEY (id);

ALTER TABLE ONLY public."Visitors"
    ADD CONSTRAINT "Visitors_pkey" PRIMARY KEY (id);

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT "Appointments_pkey" PRIMARY KEY (id);

ALTER TABLE ONLY public."Notifications"
    ADD CONSTRAINT "Notifications_pkey" PRIMARY KEY (id);

ALTER TABLE ONLY public."Audits"
    ADD CONSTRAINT "Audits_pkey" PRIMARY KEY (id);

ALTER TABLE ONLY public."EmailOtp"
    ADD CONSTRAINT "EmailOtp_pkey" PRIMARY KEY (id);

--
-- UNIQUE CONSTRAINTS
--

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT "Users_email_key" UNIQUE (email);
CREATE UNIQUE INDEX "Users_email_lower_key"
    ON public."Users" (LOWER(BTRIM(email))) WHERE email IS NOT NULL;

-- Phone numbers are not globally unique across employees or organizations.

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT "Users_fcm_token_key" UNIQUE (fcm_token);

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT "Users_google_access_token_key" UNIQUE (google_access_token);

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT "Users_google_refresh_token_key" UNIQUE (google_refresh_token);

ALTER TABLE ONLY public."Employee"
    ADD CONSTRAINT "Employee_google_access_token_key" UNIQUE (google_access_token);

ALTER TABLE ONLY public."Employee"
    ADD CONSTRAINT "Employee_google_refresh_token_key" UNIQUE (google_refresh_token);

CREATE UNIQUE INDEX "EmailOtp_email_organization_key"
    ON public."EmailOtp" (
      email,
      (COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid))
    );

--
-- FOREIGN KEYS
--

ALTER TABLE ONLY public."Organizations"
    ADD CONSTRAINT "Organizations_plan_id_fkey" FOREIGN KEY (plan_id) REFERENCES public."Plans"(id);

ALTER TABLE ONLY public."Organizations"
    ADD CONSTRAINT org_admin FOREIGN KEY (org_admin_id) REFERENCES public."Users"(id);

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT fk_user_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);

ALTER TABLE ONLY public."Departments"
    ADD CONSTRAINT fk_department_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);

ALTER TABLE ONLY public."Notifications"
    ADD CONSTRAINT fk_notification_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);

ALTER TABLE ONLY public."Notifications"
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public."Users"(id);

ALTER TABLE ONLY public."Audits"
    ADD CONSTRAINT fk_audit_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);

ALTER TABLE ONLY public."EmailOtp"
    ADD CONSTRAINT fk_otp_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);

ALTER TABLE ONLY public."Employee"
    ADD CONSTRAINT employee_department_fkey FOREIGN KEY (department) REFERENCES public."Departments"(id);

ALTER TABLE ONLY public."Employee"
    ADD CONSTRAINT employee_user_id_fkey FOREIGN KEY (user_id) REFERENCES public."Users"(id);

ALTER TABLE ONLY public."Receptionist"
    ADD CONSTRAINT receptionist_user_id_fkey FOREIGN KEY (user_id) REFERENCES public."Users"(id);

ALTER TABLE ONLY public."Visitors"
    ADD CONSTRAINT visitors_user_id_fkey FOREIGN KEY (user_id) REFERENCES public."Users"(id);

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT appointments_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public."Employee"(id);

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT appointments_visitor_id_fkey FOREIGN KEY (visitor_id) REFERENCES public."Visitors"(id);

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT appointments_schedule_by_fkey FOREIGN KEY (schedule_by) REFERENCES public."Users"(id);

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT appointments_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public."Users"(id);

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT appointments_checkout_by_fkey FOREIGN KEY (checkout_by) REFERENCES public."Users"(id);

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT fk_appointment_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);

--
-- SEED DATA: Plans
--

INSERT INTO public."Plans" (
    id, name, type, no_of_users, no_of_admins, no_of_visitors, storage_gb,
    features, description, support, price, list_price, billing_interval, trial_days,
    created_at, is_active
) VALUES
(
    'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    'Basic',
    'basic',
    5,
    1,
    1000,
    NULL,
    '{"walk_in_check_in": true, "pre_schedule_check_in": true, "email_notifications": true, "basic_visitor_reports": true, "role_based_access": true, "mfa_security": true}'::jsonb,
    'Experience Visit MI firsthand with essential visitor management features before choosing the right plan for your organization.',
    '48/hrs Support',
    999.00,
    1499.00,
    'month',
    30,
    now(),
    true
),
(
    '298cca35-bfbb-4e3f-8024-d1367f8b0937',
    'Business',
    'business',
    25,
    5,
    5000,
    NULL,
    '{"walk_in_check_in": true, "pre_schedule_check_in": true, "email_notifications": true, "basic_visitor_reports": true, "audit_logs": true, "role_based_access": true, "mfa_security": true, "smart_reports": true, "live_chat": true}'::jsonb,
    'Advanced modules for growing organizations that need enhanced security, automation, and operational control.',
    '24/hrs Support',
    2499.00,
    NULL,
    'month',
    0,
    '2026-07-15 13:08:16.417675+05:30',
    true
),
(
    'b2c3d4e5-f6a7-8901-bcde-f12345678901',
    'Enterprise',
    'enterprise',
    NULL,
    NULL,
    NULL,
    NULL,
    '{"walk_in_check_in": true, "pre_schedule_check_in": true, "email_notifications": true, "audit_logs": true, "role_based_access": true, "mfa_security": true, "smart_reports": true, "live_chat": true}'::jsonb,
    'A comprehensive, enterprise-grade solution with advanced integrations, analytics, customization, and maximum scalability.',
    '8/5 Dedicated Support',
    4999.00,
    NULL,
    'month',
    0,
    now(),
    true
)
ON CONFLICT (id) DO NOTHING;

--
-- SEED DATA: Organizations
-- Insert org first without org_admin_id to avoid circular FK with Users.
--

INSERT INTO public."Organizations" (
    id, created_at, updated_at, plan_id, name, contact_person, phone, email,
    gstin, address, city, state, country, pincode, is_active, org_admin_id,
    slug, storage_used
) VALUES (
    'a2890f2f-db49-48a5-8f42-0ba08d0cabab',
    '2026-07-15 13:09:16.377611+05:30',
    '2026-07-15 13:09:16.377611+05:30',
    '298cca35-bfbb-4e3f-8024-d1367f8b0937',
    'ABC Technologies Pvt Ltd',
    NULL,
    '9876543210',
    'info@abctech.com',
    '27ABCDE1234F1Z5',
    'Plot No. 12, IT Park',
    'Pune',
    'Maharashtra',
    'India',
    '411045',
    true,
    NULL,
    'abc-tech',
    0
)
ON CONFLICT (id) DO NOTHING;

--
-- SEED DATA: Users
--

INSERT INTO public."Users" (
    id, created_at, first_name, last_name, email, phone, role, password,
    last_login, birth_date, fcm_token, google_access_token, google_refresh_token,
    google_token_expiry, google_calendar_connected, organization_id, address, city,
    state, country, pincode, totp_secret, is_2fa_enabled, is_otp_authentication_email,
    profile_image, is_active, is_verified
) VALUES
(
    '97f7807a-af19-4b1a-9315-c570fe53fef3',
    '2026-07-15 13:09:16.377611+05:30',
    'Rahul', 'Sharma', 'rahul.sharma@abctech.com', 9123456789, 'admin',
    '$2b$10$nlc46uH4KlI/YC6QBdAX7Ovkpf2rFOCJeZ7hRigAAseFUbe37hMAu',
    NULL, NULL, NULL, NULL, NULL, NULL, false,
    'a2890f2f-db49-48a5-8f42-0ba08d0cabab',
    'Flat No. 302, Green Residency', 'Pune', 'Maharashtra', 'India', '411045',
    NULL, false, true, NULL, true, true
),
(
    'a39bf0a3-0ed5-4963-bce0-520af0fe5643',
    '2026-07-16 11:54:43.057402+05:30',
    'System', 'Admin', 'mgkmovies.m@gmail.com', 9999999992, 'user',
    '$2b$10$1oJpUSsz7R08JEFbNb.ovOSy7aOxfCiqbP9/v0l63rPBmOh.W6aXG',
    '2026-07-16 12:08:00.783937+05:30',
    NULL, NULL, NULL, NULL, NULL, false, NULL,
    NULL, NULL, NULL, NULL, NULL, NULL, false, true, NULL, true, true
),
(
    'e799a457-8263-451b-a709-f9a701a03a11',
    '2026-07-16 11:54:43.057402+05:30',
    'Super', 'Admin', 'manjusha.racca@gmail.com', 9999999991, 'super_admin',
    '$2b$10$NpB/0gK6of./7D12KGFLmemtsPxgBQmJ8RInFSdxnDUClGMlId5vC',
    '2026-07-16 12:22:33.613672+05:30',
    NULL, NULL, NULL, NULL, NULL, false, NULL,
    NULL, NULL, NULL, NULL, NULL, NULL, false, true, NULL, true, true
)
ON CONFLICT (id) DO NOTHING;

UPDATE public."Organizations"
SET org_admin_id = '97f7807a-af19-4b1a-9315-c570fe53fef3'
WHERE id = 'a2890f2f-db49-48a5-8f42-0ba08d0cabab'
  AND org_admin_id IS NULL;
