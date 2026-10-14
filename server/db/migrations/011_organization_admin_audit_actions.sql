-- Add audit enum values used by organization-admin management endpoints.
-- Keep the operation additive for databases initialized from older schemas.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'add_organization_admin';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'update_organization_admin';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'delete_organization_admin';

INSERT INTO public."SchemaMigrations" (id)
VALUES ('011-organization-admin-audit-actions-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
