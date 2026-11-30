-- Migration: 056_audit_trail_expansion.sql
-- Add audit actions for organization ownership transfer, admin status toggles,
-- organization/check-in settings, employee vehicles, and employee hardware assets.

ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'organization_admin_ownership_transferred';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'set_organization_admin_status';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'organization_updated';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'checkin_rules_updated';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'employee_vehicle_added';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'employee_vehicle_archived';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'employee_asset_added';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'employee_asset_updated';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'employee_asset_returned';
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'employee_asset_deleted';

INSERT INTO public."SchemaMigrations" (id)
VALUES ('056-audit-trail-expansion-v1')
ON CONFLICT (id) DO NOTHING;
