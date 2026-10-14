-- VisitMi initial schema and extensions

-- =========================================
-- EXTENSIONS
-- =========================================

-- CREATE EXTENSION IF NOT EXISTS pgcrypto;
-- CREATE EXTENSION IF NOT EXISTS pg_cron;

-- =========================================
-- ENUM TYPES
-- =========================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'role_types') THEN
        CREATE TYPE role_types AS ENUM (
            'employee',
            'visitor',
            'receptionist',
            'super_admin',
            'user',
            'admin'
        );
    END IF;
END$$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'audit_type') THEN
        CREATE TYPE audit_type AS ENUM (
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
            'add_organization_admin',
            'update_organization_admin',
            'delete_organization_admin'
        );
    END IF;
END$$;

BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'plan_type') THEN
        CREATE TYPE plan_type AS ENUM (
            'basic',
            'buisness',
            'costmise'
        );
    END IF;
END$$;




-- =========================================
-- TABLE: Plans
-- =========================================

CREATE TABLE IF NOT EXISTS public."Plans"(
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name VARCHAR(100),

    type plan_type,

    no_of_users INT,

    no_of_visitors INT,

    storage_gb INT,

    features JSONB,

    price NUMERIC(10,2),

    created_at TIMESTAMPTZ DEFAULT now()
);



-- =========================================
-- TABLE: Departments
-- =========================================

-- CREATE TABLE IF NOT EXISTS public."Departments" (
--     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
--     name VARCHAR(255)
-- );

-- =========================================
-- TABLE: Users
-- =========================================

-- CREATE TABLE IF NOT EXISTS public."Users" (
--     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

--     first_name VARCHAR(255),
--     last_name VARCHAR(255),

--     email VARCHAR(255) UNIQUE,
--     phone BIGINT UNIQUE,

--     role role_types,

--     password VARCHAR(255),

--     last_login TIMESTAMPTZ,
--     birth_date DATE,

--     fcm_token VARCHAR(255) UNIQUE,

--     google_access_token TEXT UNIQUE,
--     google_refresh_token TEXT UNIQUE,
--     google_token_expiry BIGINT,
--     google_calendar_connected BOOLEAN DEFAULT false
-- );

-- =========================================
-- TABLE: Employee
-- =========================================

-- CREATE TABLE IF NOT EXISTS public."Employee" (
--     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

--     position VARCHAR(255),
--     department UUID,
--     user_id UUID,
--     company VARCHAR(255),

--     google_access_token TEXT UNIQUE,
--     google_refresh_token TEXT UNIQUE,
--     google_token_expiry BIGINT,
--     google_calendar_connected BOOLEAN DEFAULT false,

--     CONSTRAINT Employee_user_id_fkey
--         FOREIGN KEY (user_id)
--         REFERENCES public."Users"(id),

--     CONSTRAINT Employee_department_fkey
--         FOREIGN KEY (department)
--         REFERENCES public."Departments"(id)
-- );

-- =========================================
-- TABLE: Receptionist
-- =========================================

-- CREATE TABLE IF NOT EXISTS public."Receptionist" (
--     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

--     user_id UUID,

--     CONSTRAINT Receptionist_user_id_fkey
--         FOREIGN KEY (user_id)
--         REFERENCES public."Users"(id)
-- );

-- =========================================
-- TABLE: Visitors
-- =========================================

-- CREATE TABLE IF NOT EXISTS public."Visitors" (
--     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

--     is_laptop BOOLEAN DEFAULT false,
--     laptop_make VARCHAR(255),
--     laptop_model VARCHAR(255),
--     laptop_serial_no VARCHAR(255),

--     is_vehicle BOOLEAN DEFAULT false,
--     vehicle_no VARCHAR(255),

--     pass_id VARCHAR(255),

--     position VARCHAR(255),
--     company VARCHAR(255),

--     user_id UUID,

--     photo TEXT,

--     CONSTRAINT Visitors_user_id_fkey
--         FOREIGN KEY (user_id)
--         REFERENCES public."Users"(id)
-- );

-- =========================================
-- TABLE: Appointments
-- =========================================

-- CREATE TABLE IF NOT EXISTS public."Appointments" (
--     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

--     employee_id UUID,
--     visitor_id UUID,

--     check_in TIMESTAMPTZ,
--     check_out TIMESTAMPTZ,
--     date_time TIMESTAMPTZ,

--     is_preschedule BOOLEAN DEFAULT false,
--     is_approve BOOLEAN DEFAULT false,

--     is_laptop BOOLEAN DEFAULT false,
--     make VARCHAR(255),
--     model VARCHAR(255),
--     serial_no VARCHAR(255),

--     is_vehicle BOOLEAN,
--     vehicle_no VARCHAR(255),

--     pass_id VARCHAR(255),

--     visitor_company VARCHAR(255),
--     visitor_position VARCHAR(255),

--     is_rejected BOOLEAN DEFAULT false,

--     visitor_img TEXT,

--     purpose VARCHAR(255),

--     schedule_by UUID,
--     approved_by UUID,
--     checkout_by UUID,

--     CONSTRAINT Appointments_employee_id_fkey
--         FOREIGN KEY (employee_id)
--         REFERENCES public."Employee"(id),

--     CONSTRAINT Appointments_visitor_id_fkey
--         FOREIGN KEY (visitor_id)
--         REFERENCES public."Visitors"(id),

--     CONSTRAINT Appointments_schedule_by_fkey
--         FOREIGN KEY (schedule_by)
--         REFERENCES public."Users"(id),

--     CONSTRAINT Appointments_approved_by_fkey
--         FOREIGN KEY (approved_by)
--         REFERENCES public."Users"(id),

--     CONSTRAINT Appointments_checkout_by_fkey
--         FOREIGN KEY (checkout_by)
--         REFERENCES public."Users"(id)
-- );

-- =========================================
-- TABLE: Notifications
-- =========================================

-- CREATE TABLE IF NOT EXISTS public."Notifications" (
--     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

--     user_id UUID,
--     message TEXT,

--     CONSTRAINT Notifications_user_id_fkey
--         FOREIGN KEY (user_id)
--         REFERENCES public."Users"(id)
-- );

-- =========================================
-- TABLE: Audits
-- =========================================

-- CREATE TABLE IF NOT EXISTS public."Audits" (
--     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

--     ip_address VARCHAR(255),

--     audit_record JSON,

--     action audit_type
-- );

-- =========================================
-- TABLE: email_otp
-- =========================================

-- CREATE TABLE IF NOT EXISTS public.email_otp (
--     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

--     email VARCHAR(255) UNIQUE,

--     expires_at TIMESTAMPTZ,

--     otp BIGINT
-- );

-- =========================================
-- CRON JOB
-- Delete expired OTPs every minute
-- =========================================
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- SELECT cron.schedule(
--     'delete-expired-otps',
--     '* * * * *',
--     $$
--     DELETE FROM public.email_otp
--     WHERE expires_at < NOW()
--     $$
-- );

ALTER TABLE "Users"

ADD COLUMN organization_id UUID,

ADD CONSTRAINT fk_user_org
FOREIGN KEY (organization_id)
REFERENCES organizations(id);


ALTER TABLE "Departments"

ADD COLUMN organization_id UUID,

ADD CONSTRAINT fk_department_org
FOREIGN KEY (organization_id)
REFERENCES organizations(id);


ALTER TABLE "Notifications"

ADD COLUMN organization_id UUID,

ADD CONSTRAINT fk_notification_org
FOREIGN KEY (organization_id)
REFERENCES organizations(id);


ALTER TABLE "Audits"

ADD COLUMN organization_id UUID,

ADD CONSTRAINT fk_audit_org
FOREIGN KEY (organization_id)
REFERENCES organizations(id);


ALTER TABLE email_otp

ADD COLUMN organization_id UUID,

ADD CONSTRAINT fk_otp_org
FOREIGN KEY (organization_id)
REFERENCES organizations(id);



