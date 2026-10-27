BEGIN;

ALTER TABLE public."Plans"
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public."EnterpriseQuoteRequests" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_name varchar(255) NOT NULL,
  contact_name varchar(201) NOT NULL,
  contact_email varchar(255) NOT NULL,
  phone varchar(20) NOT NULL,
  requested_users integer NOT NULL CHECK (requested_users > 0),
  requested_admins integer NOT NULL CHECK (requested_admins > 0),
  expected_visitors_per_month integer NOT NULL CHECK (expected_visitors_per_month > 0),
  requested_storage_gb integer NOT NULL CHECK (requested_storage_gb > 0),
  billing_interval varchar(20) NOT NULL CHECK (billing_interval IN ('month', 'year')),
  requirements text,
  status varchar(20) NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'quoted', 'converted', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS enterprise_quote_requests_created_idx
  ON public."EnterpriseQuoteRequests" (created_at DESC);

INSERT INTO public."SchemaMigrations" (id)
VALUES ('028-enterprise-quote-requests-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
