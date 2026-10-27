BEGIN;

-- The current catalog is priced once per organization per month. Existing
-- Razorpay plans are immutable, so clear catalog links until each tier is
-- relinked or recreated at its updated monthly amount by a platform admin.
UPDATE public."Plans"
SET name = 'Basic',
    no_of_users = 5,
    no_of_admins = 1,
    no_of_branches = NULL,
    no_of_visitors = 1000,
    storage_gb = NULL,
    price = 999,
    list_price = 1499,
    billing_interval = 'month',
    trial_days = 30,
    support = '48/hrs Support',
    features = '{"walk_in_check_in":true,"pre_schedule_check_in":true,"email_notifications":true,"basic_visitor_reports":true,"role_based_access":true,"mfa_security":true}'::jsonb,
    razorpay_plan_id = NULL
WHERE lower(type) = 'basic';

UPDATE public."Plans"
SET name = 'Business',
    no_of_users = 25,
    no_of_admins = 5,
    no_of_branches = NULL,
    no_of_visitors = 5000,
    storage_gb = NULL,
    price = 2499,
    list_price = NULL,
    billing_interval = 'month',
    trial_days = 0,
    support = '24/hrs Support',
    features = '{"walk_in_check_in":true,"pre_schedule_check_in":true,"email_notifications":true,"basic_visitor_reports":true,"audit_logs":true,"role_based_access":true,"mfa_security":true,"smart_reports":true,"live_chat":true}'::jsonb,
    razorpay_plan_id = NULL
WHERE lower(type) = 'business';

UPDATE public."Plans"
SET name = 'Enterprise',
    no_of_users = NULL,
    no_of_admins = NULL,
    no_of_branches = NULL,
    no_of_visitors = NULL,
    storage_gb = NULL,
    price = 4999,
    list_price = NULL,
    billing_interval = 'month',
    trial_days = 0,
    support = '8/5 Dedicated Support',
    features = '{"walk_in_check_in":true,"pre_schedule_check_in":true,"email_notifications":true,"audit_logs":true,"role_based_access":true,"mfa_security":true,"smart_reports":true,"live_chat":true}'::jsonb,
    razorpay_plan_id = NULL
WHERE lower(type) = 'enterprise';

INSERT INTO public."SchemaMigrations" (id)
VALUES ('027-flat-monthly-plan-tiers-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
