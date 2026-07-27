--
-- PostgreSQL database dump
--

\restrict VaH4llhpz5azZntOSZYOHKuugbeUqY7QrDyfdI9m36ewECnWDz4wFa0sx4KNmQI

-- Dumped from database version 18.3
-- Dumped by pg_dump version 18.3

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: audit_type; Type: TYPE; Schema: public; Owner: postgres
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
    'checkout_failed'
);


ALTER TYPE public.audit_type OWNER TO postgres;

--
-- Name: plan_type; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.plan_type AS ENUM (
    'basic',
    'business',
    'enterprise'
);


ALTER TYPE public.plan_type OWNER TO postgres;

--
-- Name: role_types; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.role_types AS ENUM (
    'employee',
    'visitor',
    'receptionist',
    'super_admin',
    'user',
    'admin'
);


ALTER TYPE public.role_types OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: Appointments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Appointments" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    employee_id uuid,
    visitor_id uuid,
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
    schedule_by uuid,
    approved_by uuid,
    checkout_by uuid
);


ALTER TABLE public."Appointments" OWNER TO postgres;

--
-- Name: Audits; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Audits" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    ip_address character varying(255),
    audit_record json,
    action public.audit_type,
    organization_id uuid
);


ALTER TABLE public."Audits" OWNER TO postgres;

--
-- Name: Departments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Departments" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    name character varying(255),
    organization_id uuid
);


ALTER TABLE public."Departments" OWNER TO postgres;

--
-- Name: EmailOtp; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."EmailOtp" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    email character varying(255),
    expires_at timestamp with time zone,
    otp bigint,
    organization_id uuid
);


ALTER TABLE public."EmailOtp" OWNER TO postgres;

--
-- Name: Employee; Type: TABLE; Schema: public; Owner: postgres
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


ALTER TABLE public."Employee" OWNER TO postgres;

--
-- Name: Notifications; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Notifications" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id uuid,
    message text,
    organization_id uuid
);


ALTER TABLE public."Notifications" OWNER TO postgres;

--
-- Name: Organizations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Organizations" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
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
    storage_used bigint DEFAULT 0 NOT NULL
);


ALTER TABLE public."Organizations" OWNER TO postgres;

--
-- Name: Plans; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Plans" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(100),
    type public.plan_type,
    no_of_users integer,
    no_of_visitors integer,
    storage_gb integer,
    features jsonb,
    price numeric(10,2),
    created_at timestamp with time zone DEFAULT now(),
    is_active boolean DEFAULT true NOT NULL
);


ALTER TABLE public."Plans" OWNER TO postgres;

--
-- Name: Receptionist; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Receptionist" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id uuid
);


ALTER TABLE public."Receptionist" OWNER TO postgres;

--
-- Name: Users; Type: TABLE; Schema: public; Owner: postgres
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
    is_2fa_enabled boolean DEFAULT false
);


ALTER TABLE public."Users" OWNER TO postgres;

--
-- Name: Visitors; Type: TABLE; Schema: public; Owner: postgres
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
    photo text
);


ALTER TABLE public."Visitors" OWNER TO postgres;

--
-- Data for Name: Appointments; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Appointments" (id, created_at, employee_id, visitor_id, check_in, check_out, date_time, is_preschedule, is_approve, is_laptop, make, model, serial_no, is_vehicle, vehicle_no, pass_id, visitor_company, visitor_position, is_rejected, visitor_img, purpose, schedule_by, approved_by, checkout_by) FROM stdin;
\.


--
-- Data for Name: Audits; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Audits" (id, created_at, ip_address, audit_record, action, organization_id) FROM stdin;
999e0a6f-6cb4-4576-8c1b-52a4b66d9edc	2026-07-16 11:46:41.359871+05:30	127.0.0.1	{"email":"manjushagk55@gmail.com","password":"Pass@123","error":"We couldn't find that account."}	signin_failed	\N
d4880796-79d8-4f60-91ac-ea9ecde29f7b	2026-07-16 12:02:04.792269+05:30	127.0.0.1	{"updated_by":{"email":"manjusha.racca@gmail.com","name":"Super Admin","phone":"9999999991","last_login":"2026-07-16T06:32:00.603Z"},"id":"e799a457-8263-451b-a709-f9a701a03a11","first_name":"Super","last_name":"Admin","email":"manjusha.racca@gmail.com","role":"super_admin","google_calendar_connected":false,"phone":"9999999991","birth_date":null,"last_login":"2026-07-16T06:32:00.603Z","created_at":"2026-07-16T06:24:43.057Z","position":null,"company":null,"department_id":null,"department":null}	signin	\N
409d0f23-e653-4942-ade3-0c7cb34e117b	2026-07-16 12:03:25.243165+05:30	127.0.0.1	{"updated_by":{"email":"manjusha.racca@gmail.com","name":"Super Admin","phone":"9999999991"},"message":"User logged out successfully"}	logout	\N
c508cb7f-05bf-4fcb-a790-d04a43508a04	2026-07-16 12:03:41.147819+05:30	127.0.0.1	{"updated_by":{"email":"manjusha.racca@gmail.com","name":"Super Admin","phone":"9999999991","last_login":"2026-07-16T06:33:36.893Z"},"id":"e799a457-8263-451b-a709-f9a701a03a11","first_name":"Super","last_name":"Admin","email":"manjusha.racca@gmail.com","role":"super_admin","google_calendar_connected":false,"phone":"9999999991","birth_date":null,"last_login":"2026-07-16T06:33:36.893Z","created_at":"2026-07-16T06:24:43.057Z","position":null,"company":null,"department_id":null,"department":null}	signin	\N
408aa5cb-b5d6-40f6-8ed1-ef9bbfefe19b	2026-07-16 12:07:34.279296+05:30	127.0.0.1	{"updated_by":{"email":"manjusha.racca@gmail.com","name":"Super Admin","phone":"9999999991"},"message":"User logged out successfully"}	logout	\N
f7e3dcba-3c32-4878-804c-518e6948b6dd	2026-07-16 12:08:04.728336+05:30	127.0.0.1	{"updated_by":{"email":"mgkmovies.m@gmail.com","name":"System Admin","phone":"9999999992","last_login":"2026-07-16T06:38:00.783Z"},"id":"a39bf0a3-0ed5-4963-bce0-520af0fe5643","first_name":"System","last_name":"Admin","email":"mgkmovies.m@gmail.com","role":"user","google_calendar_connected":false,"phone":"9999999992","birth_date":null,"last_login":"2026-07-16T06:38:00.783Z","created_at":"2026-07-16T06:24:43.057Z","position":null,"company":null,"department_id":null,"department":null}	signin	\N
e7d22813-2e07-4a4a-9c34-18fff34ff647	2026-07-16 12:08:45.788696+05:30	127.0.0.1	{"updated_by":{"email":"mgkmovies.m@gmail.com","name":"System Admin","phone":"9999999992"},"message":"User logged out successfully"}	logout	\N
4410f7a7-b5f2-410e-b544-b4072e703497	2026-07-16 12:14:45.936609+05:30	127.0.0.1	{"updated_by":{"email":"manjusha.racca@gmail.com","name":"Super Admin","phone":"9999999991","last_login":"2026-07-16T06:44:41.244Z"},"id":"e799a457-8263-451b-a709-f9a701a03a11","first_name":"Super","last_name":"Admin","email":"manjusha.racca@gmail.com","role":"super_admin","google_calendar_connected":false,"phone":"9999999991","birth_date":null,"last_login":"2026-07-16T06:44:41.244Z","created_at":"2026-07-16T06:24:43.057Z","position":null,"company":null,"department_id":null,"department":null}	signin	\N
6cf58b17-f7bf-4cbb-a744-927766a3b0da	2026-07-16 12:22:16.623728+05:30	127.0.0.1	{"updated_by":{"email":"manjusha.racca@gmail.com","name":"Super Admin","phone":"9999999991"},"message":"User logged out successfully"}	logout	\N
00cd50cf-ca01-4db4-9d54-5cc2102ca503	2026-07-16 12:22:38.4111+05:30	127.0.0.1	{"updated_by":{"email":"manjusha.racca@gmail.com","name":"Super Admin","phone":"9999999991","last_login":"2026-07-16T06:52:33.613Z"},"id":"e799a457-8263-451b-a709-f9a701a03a11","first_name":"Super","last_name":"Admin","email":"manjusha.racca@gmail.com","role":"super_admin","google_calendar_connected":false,"phone":"9999999991","birth_date":null,"last_login":"2026-07-16T06:52:33.613Z","created_at":"2026-07-16T06:24:43.057Z","position":null,"company":null,"department_id":null,"department":null}	signin	\N
\.


--
-- Data for Name: Departments; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Departments" (id, created_at, name, organization_id) FROM stdin;
\.


--
-- Data for Name: EmailOtp; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."EmailOtp" (id, created_at, email, expires_at, otp, organization_id) FROM stdin;
\.


--
-- Data for Name: Employee; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Employee" (id, created_at, "position", department, user_id, company, google_access_token, google_refresh_token, google_token_expiry, google_calendar_connected) FROM stdin;
\.


--
-- Data for Name: Notifications; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Notifications" (id, created_at, user_id, message, organization_id) FROM stdin;
\.


--
-- Data for Name: Organizations; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Organizations" (id, created_at, plan_id, name, contact_person, phone, email, gstin, address, city, state, country, pincode, is_active, org_admin_id, slug, storage_used) FROM stdin;
a2890f2f-db49-48a5-8f42-0ba08d0cabab	2026-07-15 13:09:16.377611+05:30	298cca35-bfbb-4e3f-8024-d1367f8b0937	ABC Technologies Pvt Ltd	\N	9876543210	info@abctech.com	27ABCDE1234F1Z5	Plot No. 12, IT Park	Pune	Maharashtra	India	411045	t	97f7807a-af19-4b1a-9315-c570fe53fef3	\N	0
\.


--
-- Data for Name: Plans; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Plans" (id, name, type, no_of_users, no_of_visitors, storage_gb, features, price, created_at, is_active) FROM stdin;
298cca35-bfbb-4e3f-8024-d1367f8b0937	Business	business	25	10000	60	{"preschedule": true}	\N	2026-07-15 13:08:16.417675+05:30	t
\.


--
-- Data for Name: Receptionist; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Receptionist" (id, created_at, user_id) FROM stdin;
\.


--
-- Data for Name: Users; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Users" (id, created_at, first_name, last_name, email, phone, role, password, last_login, birth_date, fcm_token, google_access_token, google_refresh_token, google_token_expiry, google_calendar_connected, organization_id, address, city, state, country, pincode, totp_secret, is_2fa_enabled) FROM stdin;
97f7807a-af19-4b1a-9315-c570fe53fef3	2026-07-15 13:09:16.377611+05:30	Rahul	Sharma	rahul.sharma@abctech.com	9123456789	admin	$2b$10$nlc46uH4KlI/YC6QBdAX7Ovkpf2rFOCJeZ7hRigAAseFUbe37hMAu	\N	\N	\N	\N	\N	\N	f	a2890f2f-db49-48a5-8f42-0ba08d0cabab	Flat No. 302, Green Residency	Pune	Maharashtra	India	411045	\N	f
a39bf0a3-0ed5-4963-bce0-520af0fe5643	2026-07-16 11:54:43.057402+05:30	System	Admin	mgkmovies.m@gmail.com	9999999992	user	$2b$10$1oJpUSsz7R08JEFbNb.ovOSy7aOxfCiqbP9/v0l63rPBmOh.W6aXG	2026-07-16 12:08:00.783937+05:30	\N	\N	\N	\N	\N	f	\N	\N	\N	\N	\N	\N	\N	f
e799a457-8263-451b-a709-f9a701a03a11	2026-07-16 11:54:43.057402+05:30	Super	Admin	manjusha.racca@gmail.com	9999999991	super_admin	$2b$10$NpB/0gK6of./7D12KGFLmemtsPxgBQmJ8RInFSdxnDUClGMlId5vC	2026-07-16 12:22:33.613672+05:30	\N	\N	\N	\N	\N	f	\N	\N	\N	\N	\N	\N	\N	f
\.


--
-- Data for Name: Visitors; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Visitors" (id, created_at, is_laptop, laptop_make, laptop_model, laptop_serial_no, is_vehicle, vehicle_no, pass_id, "position", company, user_id, photo) FROM stdin;
\.


--
-- Name: Appointments Appointments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT "Appointments_pkey" PRIMARY KEY (id);


--
-- Name: Audits Audits_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Audits"
    ADD CONSTRAINT "Audits_pkey" PRIMARY KEY (id);


--
-- Name: Departments Departments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Departments"
    ADD CONSTRAINT "Departments_pkey" PRIMARY KEY (id);


--
-- Name: EmailOtp EmailOtp_email_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."EmailOtp"
    ADD CONSTRAINT "EmailOtp_email_key" UNIQUE (email);


--
-- Name: EmailOtp EmailOtp_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."EmailOtp"
    ADD CONSTRAINT "EmailOtp_pkey" PRIMARY KEY (id);


--
-- Name: Employee Employee_google_access_token_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Employee"
    ADD CONSTRAINT "Employee_google_access_token_key" UNIQUE (google_access_token);


--
-- Name: Employee Employee_google_refresh_token_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Employee"
    ADD CONSTRAINT "Employee_google_refresh_token_key" UNIQUE (google_refresh_token);


--
-- Name: Employee Employee_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Employee"
    ADD CONSTRAINT "Employee_pkey" PRIMARY KEY (id);


--
-- Name: Notifications Notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Notifications"
    ADD CONSTRAINT "Notifications_pkey" PRIMARY KEY (id);


--
-- Name: Organizations Organizations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Organizations"
    ADD CONSTRAINT "Organizations_pkey" PRIMARY KEY (id);


--
-- Name: Plans Plans_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Plans"
    ADD CONSTRAINT "Plans_pkey" PRIMARY KEY (id);


--
-- Name: Receptionist Receptionist_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Receptionist"
    ADD CONSTRAINT "Receptionist_pkey" PRIMARY KEY (id);


--
-- Name: Users Users_email_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT "Users_email_key" UNIQUE (email);


--
-- Name: Users Users_fcm_token_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT "Users_fcm_token_key" UNIQUE (fcm_token);


--
-- Name: Users Users_google_access_token_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT "Users_google_access_token_key" UNIQUE (google_access_token);


--
-- Name: Users Users_google_refresh_token_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT "Users_google_refresh_token_key" UNIQUE (google_refresh_token);


--
-- Name: Users Users_phone_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT "Users_phone_key" UNIQUE (phone);


--
-- Name: Users Users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT "Users_pkey" PRIMARY KEY (id);


--
-- Name: Visitors Visitors_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Visitors"
    ADD CONSTRAINT "Visitors_pkey" PRIMARY KEY (id);


--
-- Name: Organizations Organizations_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Organizations"
    ADD CONSTRAINT "Organizations_plan_id_fkey" FOREIGN KEY (plan_id) REFERENCES public."Plans"(id);


--
-- Name: Appointments appointments_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT appointments_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public."Users"(id);


--
-- Name: Appointments appointments_checkout_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT appointments_checkout_by_fkey FOREIGN KEY (checkout_by) REFERENCES public."Users"(id);


--
-- Name: Appointments appointments_employee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT appointments_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public."Employee"(id);


--
-- Name: Appointments appointments_schedule_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT appointments_schedule_by_fkey FOREIGN KEY (schedule_by) REFERENCES public."Users"(id);


--
-- Name: Appointments appointments_visitor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Appointments"
    ADD CONSTRAINT appointments_visitor_id_fkey FOREIGN KEY (visitor_id) REFERENCES public."Visitors"(id);


--
-- Name: Employee employee_department_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Employee"
    ADD CONSTRAINT employee_department_fkey FOREIGN KEY (department) REFERENCES public."Departments"(id);


--
-- Name: Employee employee_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Employee"
    ADD CONSTRAINT employee_user_id_fkey FOREIGN KEY (user_id) REFERENCES public."Users"(id);


--
-- Name: Audits fk_audit_org; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Audits"
    ADD CONSTRAINT fk_audit_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);


--
-- Name: Departments fk_department_org; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Departments"
    ADD CONSTRAINT fk_department_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);


--
-- Name: Notifications fk_notification_org; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Notifications"
    ADD CONSTRAINT fk_notification_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);


--
-- Name: EmailOtp fk_otp_org; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."EmailOtp"
    ADD CONSTRAINT fk_otp_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);


--
-- Name: Users fk_user_org; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Users"
    ADD CONSTRAINT fk_user_org FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);


--
-- Name: Departments fk_users_organization; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Departments"
    ADD CONSTRAINT fk_users_organization FOREIGN KEY (organization_id) REFERENCES public."Organizations"(id);


--
-- Name: Notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Notifications"
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public."Users"(id);


--
-- Name: Organizations org_admin; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Organizations"
    ADD CONSTRAINT org_admin FOREIGN KEY (org_admin_id) REFERENCES public."Users"(id);


--
-- Name: Receptionist receptionist_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Receptionist"
    ADD CONSTRAINT receptionist_user_id_fkey FOREIGN KEY (user_id) REFERENCES public."Users"(id);


--
-- Name: Visitors visitors_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Visitors"
    ADD CONSTRAINT visitors_user_id_fkey FOREIGN KEY (user_id) REFERENCES public."Users"(id);


--
-- PostgreSQL database dump complete
--

\unrestrict VaH4llhpz5azZntOSZYOHKuugbeUqY7QrDyfdI9m36ewECnWDz4wFa0sx4KNmQI

