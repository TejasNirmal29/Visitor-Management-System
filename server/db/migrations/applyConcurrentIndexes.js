const INDEXES = [
  {
    name: "Appointments_active_walkins_idx",
    table: "Appointments",
    keys: ["organization_id", "check_in"],
    predicate: "is_preschedule = false AND check_out IS NULL",
    create: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "Appointments_active_walkins_idx"
      ON public."Appointments" (organization_id, check_in)
      WHERE is_preschedule = false AND check_out IS NULL`,
  },
  {
    name: "Appointments_pending_review_idx",
    table: "Appointments",
    keys: ["organization_id", "date_time"],
    predicate: "is_approve = false AND is_rejected = false AND check_out IS NULL",
    create: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "Appointments_pending_review_idx"
      ON public."Appointments" (organization_id, date_time)
      WHERE is_approve = false AND is_rejected = false AND check_out IS NULL`,
  },
  {
    name: "FileAssets_org_active_bytes_idx",
    table: "FileAssets",
    keys: ["organization_id", "file_size_bytes"],
    predicate: "is_deleted = false",
    create: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "FileAssets_org_active_bytes_idx"
      ON public."FileAssets" (organization_id, file_size_bytes)
      WHERE is_deleted = false`,
  },
  {
    name: "EmailOtp_email_purpose_lookup_idx",
    table: "EmailOtp",
    // PostgreSQL renders the varchar expression lower(email) as lower(email::text)
    // in pg_get_indexdef; match the catalog's canonical expression.
    keys: ["lower(email::text)", "organization_id", "purpose", "expires_at"],
    predicate: "",
    create: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "EmailOtp_email_purpose_lookup_idx"
      ON public."EmailOtp" (lower(email), organization_id, purpose, expires_at)`,
  },
];

const quoteIdentifier = (identifier) => `"${identifier.replaceAll('"', '""')}"`;
const normalizeSql = (value) => String(value ?? "").toLowerCase().replace(/[()\s"]/g, "");

/** Apply migration 002 through a pg client. This function must run outside BEGIN. */
export const applyConcurrentIndexes = async (client) => {
  const { rows: validIndexes } = await client.query(
    `SELECT idx.relname, tbl.relname AS table_name, i.indisunique,
            ARRAY(
              SELECT pg_get_indexdef(i.indexrelid, key_number, true)
              FROM generate_series(1, i.indnkeyatts) key_number
              ORDER BY key_number
            ) AS keys,
            pg_get_expr(i.indpred, i.indrelid) AS predicate
       FROM pg_index i
       JOIN pg_class idx ON idx.oid = i.indexrelid
       JOIN pg_class tbl ON tbl.oid = i.indrelid
       JOIN pg_namespace ns ON ns.oid = idx.relnamespace
      WHERE ns.nspname = 'public'
        AND idx.relname = ANY($1::text[])
        AND i.indisvalid`,
    [INDEXES.map(({ name }) => name)],
  );

  for (const existing of validIndexes) {
    const expected = INDEXES.find(({ name }) => name === existing.relname);
    const valid = expected && existing.table_name === expected.table && !existing.indisunique &&
      existing.keys.length === expected.keys.length &&
      existing.keys.every((key, index) => normalizeSql(key) === normalizeSql(expected.keys[index])) &&
      normalizeSql(existing.predicate) === normalizeSql(expected.predicate);
    if (!valid) {
      throw new Error(`Valid index ${existing.relname} has drifted from migration 002; it was preserved. Reconcile it manually before retrying.`);
    }
  }

  const { rows } = await client.query(
    `SELECT idx.relname
       FROM pg_index i
       JOIN pg_class idx ON idx.oid = i.indexrelid
       JOIN pg_namespace ns ON ns.oid = idx.relnamespace
      WHERE ns.nspname = 'public'
        AND idx.relname = ANY($1::text[])
        AND NOT i.indisvalid`,
    [INDEXES.map(({ name }) => name)],
  );

  for (const { relname } of rows) {
    await client.query(`DROP INDEX CONCURRENTLY IF EXISTS public.${quoteIdentifier(relname)}`);
  }
  for (const { create } of INDEXES) await client.query(create);

  await client.query(`
    INSERT INTO public."SchemaMigrations" (id)
    VALUES ('002-concurrent-indexes-v1')
    ON CONFLICT (id) DO NOTHING
  `);
};
