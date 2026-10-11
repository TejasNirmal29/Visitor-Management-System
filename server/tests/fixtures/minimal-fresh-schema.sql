-- Synthetic schema sentinel. db:init detects this table and then builds the
-- remaining empty schema from the normal idempotent baseline migration.
-- This prevents CI from executing the repository's unclassified SQL snapshot.
CREATE TABLE public."Plans" (
  id uuid PRIMARY KEY,
  storage_gb integer,
  no_of_visitors integer,
  features jsonb
);
