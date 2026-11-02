BEGIN;

CREATE TABLE IF NOT EXISTS public."FeedbackSubmissions" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public."Users"(id) ON DELETE SET NULL,
  organization_id uuid REFERENCES public."Organizations"(id) ON DELETE SET NULL,
  feedback_type character varying(20) NOT NULL
    CHECK (feedback_type IN ('idea', 'issue', 'general')),
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  subject character varying(160) NOT NULL,
  details text NOT NULL,
  status character varying(20) NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'in_review', 'resolved')),
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT INSERT ON public."FeedbackSubmissions" TO visitmi_app;
GRANT SELECT (id, created_at) ON public."FeedbackSubmissions" TO visitmi_app;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('038-feedback-submissions-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
