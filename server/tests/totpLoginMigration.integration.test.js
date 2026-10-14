import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: path.resolve(".env") });

let adminDb;
let db;
let testDbName;
let createdRuntimeRole = false;
let migrationSql;

const localConnection = () => {
  const parsed = process.env.POSTGRES_URL
    ? new URL(process.env.POSTGRES_URL)
    : new URL(`postgresql://${encodeURIComponent(process.env.POSTGRES_USER || process.env.DB_USER)}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD)}@${process.env.POSTGRES_HOST || process.env.DB_HOST}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || process.env.DB_NAME}`);
  if (!new Set(["localhost", "127.0.0.1", "::1"]).has(parsed.hostname) || /prod|production/i.test(parsed.pathname)) {
    throw new Error("TOTP migration integration tests refuse non-local/non-development PostgreSQL");
  }
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 5432),
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    baseDatabase: decodeURIComponent(parsed.pathname.slice(1)),
  };
};

before(async () => {
  const connection = localConnection();
  testDbName = `visitmi_totp_migration_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  adminDb = postgres({ ...connection, database: connection.baseDatabase, max: 1 });
  const [runtimeRole] = await adminDb`SELECT 1 FROM pg_roles WHERE rolname = 'visitmi_app'`;
  if (!runtimeRole) {
    await adminDb`CREATE ROLE visitmi_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`;
    createdRuntimeRole = true;
  }
  await adminDb.unsafe(`CREATE DATABASE "${testDbName}"`);
  db = postgres({ ...connection, database: testDbName, max: 1 });
  migrationSql = await fs.readFile(new URL("../db/migrations/010_totp_login_challenges.sql", import.meta.url), "utf8");
  await db`CREATE TABLE public."Users" (id uuid PRIMARY KEY)`;
  await db`CREATE TABLE public."SchemaMigrations" (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
});

after(async () => {
  if (db) await db.end({ timeout: 1 });
  if (adminDb && testDbName) await adminDb.unsafe(`DROP DATABASE IF EXISTS "${testDbName}" WITH (FORCE)`);
  if (adminDb && createdRuntimeRole) await adminDb`DROP ROLE IF EXISTS visitmi_app`;
  if (adminDb) await adminDb.end({ timeout: 1 });
});

test("migration 010 creates its schema on a fresh database and reruns without duplicate objects", async () => {
  await db.unsafe(migrationSql);
  await db.unsafe(migrationSql);
  const [table] = await db`SELECT count(*)::int AS count FROM information_schema.columns
    WHERE table_schema='public' AND table_name='TotpLoginChallenges'`;
  const [ledger] = await db`SELECT count(*)::int AS count FROM public."SchemaMigrations"
    WHERE id='010-totp-login-challenges-v1'`;
  assert.equal(table.count, 7);
  assert.equal(ledger.count, 1);
});

test("migration 010 fails safely on table and index definition drift without replacing objects", async () => {
  await db`DROP TABLE public."TotpLoginChallenges" CASCADE`;
  await db`DELETE FROM public."SchemaMigrations" WHERE id='010-totp-login-challenges-v1'`;
  await db.unsafe(`CREATE TABLE public."TotpLoginChallenges" (
    challenge_hash text PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public."Users"(id) ON DELETE CASCADE,
    purpose text NOT NULL CHECK (purpose = 'totp_login'),
    session_version bigint NOT NULL, expires_at timestamptz NOT NULL,
    consumed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
  )`);
  await db`CREATE INDEX "TotpLoginChallenges_expiry_idx" ON public."TotpLoginChallenges" (expires_at)`;
  await assert.rejects(db.unsafe(migrationSql), /column definitions drifted/i);
  await db`ROLLBACK`;
  const [preserved] = await db`SELECT data_type FROM information_schema.columns
    WHERE table_schema='public' AND table_name='TotpLoginChallenges' AND column_name='challenge_hash'`;
  assert.equal(preserved.data_type, "text");
  const [noLedger] = await db`SELECT count(*)::int AS count FROM public."SchemaMigrations"
    WHERE id='010-totp-login-challenges-v1'`;
  assert.equal(noLedger.count, 0);

  await db`DROP TABLE public."TotpLoginChallenges" CASCADE`;
  await db.unsafe(migrationSql);
  await db`DROP INDEX public."TotpLoginChallenges_expiry_idx"`;
  await db`CREATE INDEX "TotpLoginChallenges_expiry_idx" ON public."TotpLoginChallenges" (user_id)`;
  await db`DELETE FROM public."SchemaMigrations" WHERE id='010-totp-login-challenges-v1'`;
  await assert.rejects(db.unsafe(migrationSql), /expiry_idx.*unexpected definition/i);
  await db`ROLLBACK`;
  const [index] = await db`SELECT a.attname AS column_name
    FROM pg_index i JOIN pg_class x ON x.oid=i.indexrelid
    JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=i.indkey[0]
    WHERE x.relname='TotpLoginChallenges_expiry_idx'`;
  assert.equal(index.column_name, "user_id", "migration must preserve rather than replace a mismatched index");
});
