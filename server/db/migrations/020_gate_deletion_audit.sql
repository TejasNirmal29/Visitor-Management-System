-- Add an audit action for explicit gate deletion.
ALTER TYPE public.audit_type ADD VALUE IF NOT EXISTS 'gate_deleted';

INSERT INTO public."SchemaMigrations" (id)
VALUES ('020-gate-deletion-audit-v1')
ON CONFLICT (id) DO NOTHING;
