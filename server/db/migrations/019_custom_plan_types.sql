-- Plan types are user-defined identifiers, not a closed list of built-in tiers.
-- Convert the legacy enum without changing any existing plan values or links.
ALTER TABLE public."Plans"
  ALTER COLUMN type TYPE character varying(50)
  USING type::text;

-- The plan_type enum is no longer used by the schema.
DROP TYPE IF EXISTS public.plan_type;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('019-custom-plan-types-v1')
ON CONFLICT (id) DO NOTHING;
