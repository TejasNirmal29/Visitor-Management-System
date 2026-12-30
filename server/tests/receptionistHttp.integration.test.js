import test, { before, after } from "node:test";
import { captureTestPhoto, installTestCamera } from "../../client/e2e/liveCamera.js";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import net from "node:net";
import { spawn } from "node:child_process";
import postgres from "postgres";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

dotenv.config({ path: path.resolve(".env") });

const localConnection = () => {
  const parsed = new URL(process.env.POSTGRES_URL);
  if (!["localhost", "127.0.0.1", "::1"].includes(parsed.hostname)) {
    throw new Error("Receptionist HTTP integration tests refuse non-local PostgreSQL");
  }
  const baseDatabase = decodeURIComponent(parsed.pathname.slice(1));
  if (!baseDatabase || /prod|production/i.test(baseDatabase)) {
    throw new Error("Receptionist HTTP integration tests require a local development database");
  }
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 5432),
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    baseDatabase,
  };
};

const ids = {
  plan: "74000000-0000-4000-8000-000000000001",
  orgA: "74000000-0000-4000-8000-000000000002",
  orgB: "74000000-0000-4000-8000-000000000003",
  admin: "74000000-0000-4000-8000-000000000011",
  receptionist: "74000000-0000-4000-8000-000000000012",
  employee: "74000000-0000-4000-8000-000000000013",
  foreignAdmin: "74000000-0000-4000-8000-000000000014",
  staffUser: "74000000-0000-4000-8000-000000000015",
  branchA: "74000000-0000-4000-8000-000000000051",
  branchB: "74000000-0000-4000-8000-000000000052",
  employeeRecord: "74000000-0000-4000-8000-000000000021",
  visitor: "74000000-0000-4000-8000-000000000031",
  secondVisitor: "74000000-0000-4000-8000-000000000032",
  foreignVisitor: "74000000-0000-4000-8000-000000000033",
  appointment: "74000000-0000-4000-8000-000000000041",
  foreignAppointment: "74000000-0000-4000-8000-000000000042",
  concurrentAppointment: "74000000-0000-4000-8000-000000000043",
};
const sessionIds = {
  [ids.admin]: "74000000-0000-4000-8000-000000000061",
  [ids.receptionist]: "74000000-0000-4000-8000-000000000062",
  [ids.employee]: "74000000-0000-4000-8000-000000000063",
  [ids.foreignAdmin]: "74000000-0000-4000-8000-000000000064",
  [ids.staffUser]: "74000000-0000-4000-8000-000000000065",
};

let adminDb;
let db;
let app;
let server;
let baseUrl;
let testDatabase;
let uploadDir;
let smtpServer;
let smtpPort;
let capturedMessages = [];
let testSecret;
let syntheticClientIp = 1;
let sharedIdempotencyKey;
let vitePort;
let viteProcess;

const startSmtpSink = async () => {
  smtpServer = net.createServer((socket) => {
    socket.setEncoding("utf8");
    socket.write("220 localhost VisitMI test mail sink\r\n");
    let buffer = "";
    let inData = false;
    let message = "";
    socket.on("data", (chunk) => {
      buffer += chunk;
      while (buffer.length) {
        if (inData) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end < 0) {
            message += buffer;
            buffer = "";
            break;
          }
          message += buffer.slice(0, end);
          buffer = buffer.slice(end + 5);
          capturedMessages.push(message);
          message = "";
          inData = false;
          socket.write("250 2.0.0 queued\r\n");
          continue;
        }
        const end = buffer.indexOf("\r\n");
        if (end < 0) break;
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const command = line.split(" ")[0].toUpperCase();
        if (command === "EHLO" || command === "HELO") socket.write("250-localhost\r\n250 PIPELINING\r\n");
        else if (command === "MAIL" || command === "RCPT") socket.write("250 2.1.0 OK\r\n");
        else if (command === "DATA") { inData = true; socket.write("354 End data with <CR><LF>.<CR><LF>\r\n"); }
        else if (command === "QUIT") { socket.write("221 2.0.0 Bye\r\n"); socket.end(); }
        else socket.write("250 2.0.0 OK\r\n");
      }
    });
  });
  await new Promise((resolve, reject) => {
    smtpServer.once("error", reject);
    smtpServer.listen(0, "127.0.0.1", resolve);
  });
  smtpPort = smtpServer.address().port;
};

const reservePort = async () => {
  const listener = net.createServer();
  await new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });
  const { port } = listener.address();
  await new Promise((resolve) => listener.close(resolve));
  return port;
};

const startVite = async () => {
  const clientDirectory = path.resolve(process.cwd(), "../client");
  viteProcess = spawn(process.execPath, [
    path.join(clientDirectory, "node_modules/vite/bin/vite.js"),
    "--host", "127.0.0.1", "--port", String(vitePort), "--strictPort",
  ], {
    cwd: clientDirectory,
    env: { ...process.env, VITE_API_BASE_URL: baseUrl },
    stdio: "ignore",
  });
  const viteUrl = `http://127.0.0.1:${vitePort}`;
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (viteProcess.exitCode !== null) throw new Error(`Vite exited before readiness with ${viteProcess.exitCode}`);
    try {
      const response = await fetch(viteUrl);
      if (response.ok) return viteUrl;
    } catch { /* Wait for the isolated local Vite server to start. */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("Local Vite server did not become ready in time");
};

const sessionCookie = (userId) => `token=${jwt.sign(
  { id: userId, sessionId: sessionIds[userId], sessionVersion: 0 }, testSecret, { expiresIn: "3m" },
)};`;

const request = (route, { userId = ids.receptionist, method = "GET", body, form, headers = {} } = {}) => {
  const requestHeaders = { ...headers, cookie: sessionCookie(userId), "x-forwarded-for": `192.0.2.${syntheticClientIp++}` };
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) requestHeaders.origin = "http://localhost:5173";
  if (body && !form) requestHeaders["content-type"] = "application/json";
  return fetch(`${baseUrl}${route}`, {
    method,
    headers: requestHeaders,
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
};

const multipart = (fields, photo = Buffer.from([0xff, 0xd8, 0xff, 0xd9]), mime = "image/jpeg") => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
  if (photo) form.append("visitor_photo", new Blob([photo], { type: mime }), "synthetic.jpg");
  return form;
};

const latestOtp = () => {
  const recent = capturedMessages.at(-1) ?? "";
  const match = recent.match(/Use this code[^\r\n]*:\s*([0-9]{6})/i) ?? recent.match(/\b([0-9]{6})\b/);
  assert.ok(match, "loopback SMTP sink should receive the synthetic OTP email");
  return match[1];
};

before(async () => {
  const connection = localConnection();
  testDatabase = `visitmi_reception_http_${process.pid}_${crypto.randomBytes(3).toString("hex")}`;
  adminDb = postgres({ ...connection, database: connection.baseDatabase, max: 1 });
  const [existing] = await adminDb`SELECT 1 FROM pg_database WHERE datname = ${testDatabase}`;
  assert.equal(existing, undefined, "random disposable database must not already exist");
  await adminDb.unsafe(`CREATE DATABASE "${testDatabase}"`);

  process.env.NODE_ENV = "test";
  process.env.POSTGRES_HOST = connection.host;
  process.env.POSTGRES_PORT = String(connection.port);
  process.env.POSTGRES_DB = testDatabase;
  process.env.POSTGRES_USER = connection.username;
  process.env.POSTGRES_PASSWORD = connection.password;
  process.env.APP_URL = "http://localhost:5173";
  vitePort = await reservePort();
  process.env.APP_URL = `http://127.0.0.1:${vitePort}`;
  process.env.ALLOWED_ORIGINS = `http://127.0.0.1:${vitePort}`;
  process.env.JWT_SECRET = testSecret = crypto.randomBytes(48).toString("base64url");
  process.env.OTP_SECRET = crypto.randomBytes(48).toString("base64url");
  process.env.SMTP_FROM = "visitmi-test@example.invalid";
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_SECURE = "false";
  process.env.SMTP_USER = "";
  process.env.SMTP_PASS = "";
  await startSmtpSink();
  process.env.SMTP_PORT = String(smtpPort);
  uploadDir = path.join(os.tmpdir(), `visitmi-reception-http-${process.pid}-${crypto.randomBytes(3).toString("hex")}`);
  process.env.UPLOAD_BASE_DIR = uploadDir;
  await fs.mkdir(path.join(uploadDir, "visitor_photos"), { recursive: true });

  db = (await import("../db/database.js")).default;
  await db`CREATE TABLE "Plans" (
    id uuid PRIMARY KEY, name text, storage_gb integer NOT NULL, no_of_visitors integer NOT NULL,
    no_of_users integer NOT NULL DEFAULT 100, no_of_admins integer, no_of_branches integer,
    price numeric, list_price numeric, billing_interval text, support text,
    trial_days integer DEFAULT 0, type text DEFAULT 'basic', razorpay_plan_id text,
    is_active boolean NOT NULL DEFAULT true,
    is_public boolean NOT NULL DEFAULT true, features jsonb NOT NULL DEFAULT '{}'
  )`;
  await db`CREATE TABLE "Organizations" (
    id uuid PRIMARY KEY, name text, plan_id uuid NOT NULL REFERENCES "Plans"(id),
    is_active boolean NOT NULL DEFAULT true, storage_used double precision NOT NULL DEFAULT 0,
    slug text UNIQUE, org_admin_id uuid, subscription_ends_on date,
    checkin_form_config jsonb NOT NULL DEFAULT '{"require_id_document":false,"require_visitor_photo":true,"require_company":true,"require_laptop":false,"require_vehicle":false,"require_email":true,"require_phone":true}'::jsonb
  )`;
  await db`CREATE TABLE "OrganizationSubscriptions" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, plan_id uuid,
    status text, current_start timestamptz, current_end timestamptz, start_at timestamptz, quantity integer,
    cancel_at_cycle_end boolean, created_at timestamptz DEFAULT now()
  )`;
  await db`CREATE TABLE "PendingOrganizationSignups" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL,
    plan_id uuid NOT NULL, status text NOT NULL, details jsonb NOT NULL DEFAULT '{}'
  )`;
  await db`CREATE TABLE "Users" (
    id uuid PRIMARY KEY, organization_id uuid REFERENCES "Organizations"(id), first_name text, last_name text,
    email text UNIQUE, phone text, password text, role text, is_active boolean NOT NULL DEFAULT true,
    session_version bigint NOT NULL DEFAULT 0, last_login timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
    mfa_enrollment_required boolean NOT NULL DEFAULT false,
    birth_date date, google_calendar_connected boolean NOT NULL DEFAULT false,
    is_2fa_enabled boolean NOT NULL DEFAULT false, is_otp_authentication_email boolean NOT NULL DEFAULT false,
    recovery_email text, recovery_phone text,
    is_recovery_email_verified boolean NOT NULL DEFAULT false, is_recovery_phone_verified boolean NOT NULL DEFAULT false
  )`;
  await db`ALTER TABLE "Organizations" ADD CONSTRAINT organizations_admin_fk FOREIGN KEY (org_admin_id) REFERENCES "Users"(id)`;
  await db`CREATE TABLE "Employee" (id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES "Users"(id), organization_id uuid, department uuid, position text, company text)`;
  await db`CREATE TABLE "Branches" (
    id uuid PRIMARY KEY, organization_id uuid NOT NULL, name text NOT NULL, address text,
    city text, state text, country text, pincode text,
    is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE "BranchMemberships" (
    user_id uuid NOT NULL, organization_id uuid NOT NULL, branch_id uuid NOT NULL,
    access_role text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, branch_id)
  )`;
  await db`CREATE TABLE "Gates" (
    id uuid PRIMARY KEY, organization_id uuid NOT NULL, branch_id uuid NOT NULL,
    name text NOT NULL, is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE "GateAssignments" (
    user_id uuid NOT NULL, organization_id uuid NOT NULL, branch_id uuid NOT NULL,
    gate_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, gate_id)
  )`;
  await db`CREATE TABLE "Notifications" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
    organization_id uuid, branch_id uuid, type text NOT NULL, title text NOT NULL,
    message text NOT NULL, link text, read_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE "AuthSessions" (
    id uuid PRIMARY KEY, user_id uuid NOT NULL, session_version bigint NOT NULL DEFAULT 0,
    user_agent text, ip_address inet, created_at timestamptz NOT NULL DEFAULT now(),
    revoked_at timestamptz, expires_at timestamptz NOT NULL,
    last_seen_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE "Departments" (id uuid PRIMARY KEY, organization_id uuid, name text)`;
  await db`CREATE TABLE "Visitors" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
    first_name text, last_name text, email text, phone text, organization_id uuid NOT NULL, user_id uuid,
    is_laptop boolean, laptop_make text, laptop_model text, laptop_serial_no text,
    is_vehicle boolean, vehicle_no text, position text, company text, photo text,
    id_document_type varchar(50) DEFAULT NULL, id_document_name varchar(100) DEFAULT NULL, id_document_number varchar(100) DEFAULT NULL,
    id_document_url text DEFAULT NULL,
    compliance_documents jsonb DEFAULT '[]'::jsonb,
    visitor_category varchar(100) DEFAULT 'guest'
  )`;
  await db`CREATE TABLE "Appointments" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
    employee_id uuid, visitor_id uuid NOT NULL REFERENCES "Visitors"(id), check_in timestamptz,
    check_out timestamptz, date_time timestamptz, pass_id text, is_preschedule boolean DEFAULT false,
    is_laptop boolean, make text, model text, serial_no text, is_vehicle boolean, vehicle_no text,
    visitor_company text, visitor_position text, visitor_img text, purpose text, schedule_by uuid,
    organization_id uuid NOT NULL, other_person_name text, other_department text, other_person_phone text,
    other_person_email text, branch_id uuid, gate_id uuid, is_approve boolean NOT NULL DEFAULT false, is_rejected boolean NOT NULL DEFAULT false,
    id_document_type varchar(50) DEFAULT NULL, id_document_name varchar(100) DEFAULT NULL, id_document_number varchar(100) DEFAULT NULL,
    id_document_url text DEFAULT NULL,
    disclaimer_accepted boolean NOT NULL DEFAULT false,
    platform_terms_accepted boolean NOT NULL DEFAULT false,
    platform_terms_accepted_at timestamptz,
    platform_terms_version text,
    compliance_documents jsonb DEFAULT '[]'::jsonb,
    visitor_category varchar(100) DEFAULT 'guest',
    UNIQUE (id, organization_id)
  )`;
  await db`CREATE TABLE "VisitorBlacklist" (
    organization_id uuid NOT NULL, visitor_id uuid NOT NULL,
    reason text NOT NULL, created_by uuid NOT NULL, revoked_at timestamptz,
    PRIMARY KEY (organization_id, visitor_id)
  )`;
  await db`ALTER TABLE "Appointments" ADD COLUMN entry_decision text NOT NULL DEFAULT 'pending'`;
  await db`ALTER TABLE "Appointments" ADD COLUMN entry_decided_by uuid`;
  await db`ALTER TABLE "Appointments" ADD COLUMN entry_decided_at timestamptz`;
  await db`ALTER TABLE "Appointments" ADD COLUMN blacklisted_at_check_in boolean NOT NULL DEFAULT false`;
  await db`CREATE TABLE "AppointmentApprovalTokens" (
    token_hash character(64) PRIMARY KEY, appointment_id uuid NOT NULL, organization_id uuid NOT NULL,
    decision boolean NOT NULL, expires_at timestamptz NOT NULL, used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (appointment_id, organization_id) REFERENCES "Appointments"(id, organization_id) ON DELETE CASCADE
  )`;
  await db`CREATE TABLE "VisitorCheckInIdempotency" (
    organization_id uuid NOT NULL, idempotency_key uuid NOT NULL, request_fingerprint character(64) NOT NULL,
    appointment_id uuid, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours',
    PRIMARY KEY (organization_id, idempotency_key),
    FOREIGN KEY (appointment_id, organization_id) REFERENCES "Appointments"(id, organization_id) ON DELETE CASCADE
  )`;
  await db`CREATE TABLE "EmailOtp" (
    id bigserial PRIMARY KEY, email text NOT NULL, otp text, otp_hash varchar(64), attempts integer NOT NULL DEFAULT 0,
    max_attempts integer NOT NULL DEFAULT 5, expires_at timestamptz NOT NULL, cooldown_until timestamptz,
    organization_id uuid, purpose text NOT NULL, verified_at timestamptz
  )`;
  await db`CREATE UNIQUE INDEX emailotp_email_org_http_test_idx ON "EmailOtp" (
    email, (COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid))
  )`;
  await db`CREATE TABLE "Audits" (id bigserial PRIMARY KEY, ip_address text, audit_record jsonb, action text, organization_id uuid)`;
  await db`INSERT INTO "Plans" (id, name, storage_gb, no_of_visitors, features)
    VALUES (${ids.plan}, 'synthetic', 10, 100, '{"walk_in_check_in":true,"pre_schedule_check_in":true}')`;
  await db`INSERT INTO "Organizations" (id, name, plan_id, slug)
    VALUES (${ids.orgA}, 'Synthetic A', ${ids.plan}, 'synthetic-a'), (${ids.orgB}, 'Synthetic B', ${ids.plan}, 'synthetic-b')`;
  await db`INSERT INTO "Users" (id, organization_id, first_name, last_name, email, phone, role) VALUES
    (${ids.admin}, ${ids.orgA}, 'Synthetic', 'Admin', 'admin@a.example.invalid', '9000000001', 'admin'),
    (${ids.receptionist}, ${ids.orgA}, 'Synthetic', 'Receptionist', 'reception@a.example.invalid', '9000000002', 'receptionist'),
    (${ids.employee}, ${ids.orgA}, 'Synthetic', 'Host', 'host@a.example.invalid', '9000000003', 'employee'),
    (${ids.foreignAdmin}, ${ids.orgB}, 'Foreign', 'Admin', 'admin@b.example.invalid', '9000000004', 'admin'),
    (${ids.staffUser}, ${ids.orgA}, 'Synthetic', 'Staff', 'staff@a.example.invalid', '9000000005', 'user')`;
  await db`INSERT INTO "AuthSessions" (id,user_id,session_version,expires_at)
    VALUES
      (${sessionIds[ids.admin]},${ids.admin},0,now()+interval '3 minutes'),
      (${sessionIds[ids.receptionist]},${ids.receptionist},0,now()+interval '3 minutes'),
      (${sessionIds[ids.employee]},${ids.employee},0,now()+interval '3 minutes'),
      (${sessionIds[ids.foreignAdmin]},${ids.foreignAdmin},0,now()+interval '3 minutes'),
      (${sessionIds[ids.staffUser]},${ids.staffUser},0,now()+interval '3 minutes')`;
  await db`INSERT INTO "Branches" (id,organization_id,name) VALUES
    (${ids.branchA},${ids.orgA},'Synthetic Branch A'),(${ids.branchB},${ids.orgB},'Synthetic Branch B')`;
  await db`INSERT INTO "BranchMemberships" (user_id,organization_id,branch_id,access_role) VALUES
    (${ids.receptionist},${ids.orgA},${ids.branchA},'staff'),
    (${ids.staffUser},${ids.orgA},${ids.branchA},'staff'),
    (${ids.employee},${ids.orgA},${ids.branchA},'staff')`;
  await db`UPDATE "Organizations" SET org_admin_id = ${ids.admin} WHERE id = ${ids.orgA}`;
  const adminPassword = "SyntheticCheckinPass42!";
  await db`UPDATE "Users" SET password = ${await bcrypt.hash(adminPassword, 4)} WHERE id = ${ids.admin}`;
  await db`INSERT INTO "Employee" (id, user_id, organization_id) VALUES (${ids.employeeRecord}, ${ids.employee}, ${ids.orgA})`;
  await db`INSERT INTO "Visitors" (id, first_name, last_name, email, phone, organization_id, company, position, photo) VALUES
    (${ids.visitor}, 'Alex', 'Synthetic', 'alex@visitor.example.invalid', '+14155550199', ${ids.orgA}, 'Example Co', 'Guest', '/uploads/visitor_photos/synthetic.jpg'),
    (${ids.secondVisitor}, 'Jordan', 'Synthetic', 'jordan@visitor.example.invalid', '+14155550199', ${ids.orgA}, 'Example Co', 'Guest', null),
    (${ids.foreignVisitor}, 'Rae', 'Foreign', 'rae@visitor.example.invalid', '4155550199', ${ids.orgB}, 'Foreign Co', 'Guest', null)`;
  await db`INSERT INTO "Appointments" (id, visitor_id, organization_id, employee_id, date_time, pass_id, is_preschedule, is_approve, is_rejected, branch_id)
    VALUES (${ids.appointment}, ${ids.visitor}, ${ids.orgA}, ${ids.employeeRecord}, now() + interval '1 hour', 'VIS-SYNTHETIC-123', true, true, false, ${ids.branchA}),
      (${ids.foreignAppointment}, ${ids.foreignVisitor}, ${ids.orgB}, null, now() + interval '1 hour', 'VIS-FOREIGN-123', true, true, false, ${ids.branchB}),
      (${ids.concurrentAppointment}, ${ids.secondVisitor}, ${ids.orgA}, ${ids.employeeRecord}, now() + interval '1 hour', 'VIS-SYNTHETIC-456', true, true, false, ${ids.branchA})`;
  await fs.writeFile(path.join(uploadDir, "visitor_photos", "synthetic.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

  app = (await import("../app.js")).default;
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  process.env.VITE_API_BASE_URL = baseUrl;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (viteProcess && viteProcess.exitCode === null) {
    viteProcess.kill();
    await new Promise((resolve) => viteProcess.once("exit", resolve));
  }
  if (smtpServer) await new Promise((resolve) => smtpServer.close(resolve));
  if (db) await db.end({ timeout: 1 });
  if (adminDb && testDatabase) {
    await adminDb.unsafe(`DROP DATABASE IF EXISTS "${testDatabase}" WITH (FORCE)`);
    await adminDb.end({ timeout: 1 });
  }
  if (uploadDir) await fs.rm(uploadDir, { recursive: true, force: true });
});

test("real Express authentication, admin/user/receptionist role gates, tenant lookup and photo access", async () => {
  const unauthenticated = await fetch(`${baseUrl}/api/v1/receptionist/visitors/search?search=alex`);
  assert.equal(unauthenticated.status, 401);
  for (const userId of [ids.admin, ids.receptionist, ids.staffUser]) {
    const found = await request(`/api/v1/receptionist/visitors/search?search=4155550199&limit=20&organization_id=${ids.orgB}`, { userId });
    assert.equal(found.status, 200);
    const data = (await found.json()).data.data;
    assert.equal(data.length, 2, "client organization_id must be ignored in favor of the session tenant");
    assert.ok(data.every((visitor) => visitor.phone_masked.endsWith("0199") && !("email" in visitor) && !("phone" in visitor)));
  }
  const byForeignId = await request(`/api/v1/receptionist/visitors/search?search=${ids.foreignVisitor}`);
  assert.equal((await byForeignId.json()).data.pagination.total, 0);
  const foreignOtp = await request(`/api/v1/receptionist/visitors/${ids.foreignVisitor}/otp/send`, { method: "POST", body: {} });
  assert.equal(foreignOtp.status, 404);
  const foreignAppointment = await request(`/api/v1/receptionist/appointments/lookup?reference=${ids.foreignAppointment}`);
  assert.equal(foreignAppointment.status, 404);
  const foreignPass = await request(`/api/v1/receptionist/appointments/lookup?reference=VIS-FOREIGN-123`);
  assert.equal(foreignPass.status, 404);
  const unauthorized = await request(`/api/v1/receptionist/visitors/search?search=alex`, { userId: ids.employee });
  assert.equal(unauthorized.status, 403);

  const ownerPhoto = await request(`/uploads/visitor_photos/synthetic.jpg`);
  assert.equal(ownerPhoto.status, 200);
  const foreignPhoto = await request(`/uploads/visitor_photos/synthetic.jpg`, { userId: ids.foreignAdmin });
  assert.equal(foreignPhoto.status, 404);
  assert.equal((await fetch(`${baseUrl}/uploads/visitor_photos/synthetic.jpg`)).status, 401);
});

test("real HTTP OTP, returning check-in photo validation and idempotent retry", async () => {
  const missingPhoto = await request(`/api/v1/receptionist/visitors/${ids.visitor}/check-in`, {
    method: "POST",
    form: multipart({}, null),
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  assert.equal(missingPhoto.status, 400);
  const invalidSignature = await request(`/api/v1/receptionist/visitors/${ids.visitor}/check-in`, {
    method: "POST",
    form: multipart({}, Buffer.from("not a photo")),
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  assert.equal(invalidSignature.status, 400);
  const unsupportedMime = await request(`/api/v1/receptionist/visitors/${ids.visitor}/check-in`, {
    method: "POST",
    form: multipart({}, Buffer.from("synthetic"), "application/octet-stream"),
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  assert.equal(unsupportedMime.status, 400);
  const oversized = await request(`/api/v1/receptionist/visitors/${ids.visitor}/check-in`, {
    method: "POST",
    form: multipart({}, Buffer.alloc(5 * 1024 * 1024 + 1), "image/jpeg"),
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  assert.equal(oversized.status, 413);
  const foreignVisitorCheckIn = await request(`/api/v1/receptionist/visitors/${ids.foreignVisitor}/check-in`, {
    method: "POST", form: multipart({}), headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  assert.equal(foreignVisitorCheckIn.status, 404);
  const foreignAppointmentCheckIn = await request(`/api/v1/receptionist/appointments/${ids.foreignAppointment}/check-in`, {
    method: "POST", form: multipart({ visitor_otp: "000000", is_laptop: "false", is_vehicle: "false" }),
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  assert.equal(foreignAppointmentCheckIn.status, 404);
  const filesAfterRejected = await fs.readdir(path.join(uploadDir, "visitor_photos"));
  assert.deepEqual(filesAfterRejected, ["synthetic.jpg"]);
  const [visitsAfterRejectedUploads] = await db`SELECT count(*)::int AS count FROM "Appointments" WHERE organization_id = ${ids.orgA}`;
  assert.equal(visitsAfterRejectedUploads.count, 2, "rejected uploads must not create appointments");

  const sent = await request(`/api/v1/receptionist/visitors/${ids.visitor}/otp/send`, { method: "POST", body: {} });
  assert.equal(sent.status, 200);
  const otp = latestOtp();
  const wrongVisitorVerify = await request(`/api/v1/receptionist/visitors/${ids.secondVisitor}/otp/verify`, {
    method: "POST", body: { otp },
  });
  assert.equal(wrongVisitorVerify.status, 401);
  const wrongOtp = await request(`/api/v1/receptionist/visitors/${ids.visitor}/otp/verify`, {
    method: "POST", body: { otp: "000000" },
  });
  assert.equal(wrongOtp.status, 401);
  const concurrentVerifications = await Promise.all([
    request(`/api/v1/receptionist/visitors/${ids.visitor}/otp/verify`, { method: "POST", body: { otp } }),
    request(`/api/v1/receptionist/visitors/${ids.visitor}/otp/verify`, { method: "POST", body: { otp } }),
  ]);
  assert.deepEqual(concurrentVerifications.map((response) => response.status).sort(), [200, 409]);

  const key = crypto.randomUUID();
  sharedIdempotencyKey = key;
  const fields = {
    visitor_otp: otp, company: "Example Co", position: "Guest", employee_id: ids.employeeRecord,
    purpose: "Synthetic meeting", branch_id: ids.branchA, is_laptop: "false", is_vehicle: "false",
  };
  const [countBeforeRetry] = await db`SELECT count(*)::int AS count FROM "Appointments" WHERE organization_id = ${ids.orgA}`;
  await db`UPDATE "Organizations" SET storage_used = 10737418240 WHERE id = ${ids.orgA}`;
  const failedTransaction = await request(`/api/v1/receptionist/visitors/${ids.visitor}/check-in`, {
    method: "POST", form: multipart(fields), headers: { "Idempotency-Key": key },
  });
  assert.equal(failedTransaction.status, 400);
  const [retainedOtp] = await db`SELECT count(*)::int AS count FROM "EmailOtp"
    WHERE email = 'alex@visitor.example.invalid' AND organization_id = ${ids.orgA}`;
  assert.equal(retainedOtp.count, 1, "OTP consumption must roll back with a failed database transaction");
  await db`UPDATE "Organizations" SET storage_used = 0 WHERE id = ${ids.orgA}`;
  await db`INSERT INTO "VisitorBlacklist" (organization_id, visitor_id, reason, created_by)
    VALUES (${ids.orgA}, ${ids.visitor}, 'Staff-only security reason', ${ids.admin})`;

  const concurrentIdentical = await Promise.all([
    request(`/api/v1/receptionist/visitors/${ids.visitor}/check-in`, {
      method: "POST", form: multipart(fields), headers: { "Idempotency-Key": key },
    }),
    request(`/api/v1/receptionist/visitors/${ids.visitor}/check-in`, {
      method: "POST", form: multipart(fields), headers: { "Idempotency-Key": key },
    }),
  ]);
  assert.deepEqual(concurrentIdentical.map((response) => response.status).sort(), [200, 200]);
  const replayBodies = await Promise.all(concurrentIdentical.map((response) => response.json()));
  assert.equal(replayBodies.filter((body) => body.data.idempotent_replay).length, 1);
  assert.ok(replayBodies.every((body) => body.data.appointment.every((item) =>
    !Object.hasOwn(item, "is_blacklisted") && !Object.hasOwn(item, "blacklist_reason") && !Object.hasOwn(item, "blacklisted_at_check_in"))));
  const changedPayload = await request(`/api/v1/receptionist/visitors/${ids.visitor}/check-in`, {
    method: "POST", form: multipart({ ...fields, purpose: "Changed details" }), headers: { "Idempotency-Key": key },
  });
  assert.equal(changedPayload.status, 409);
  const countAfterRetry = await db`SELECT count(*)::int AS count FROM "Appointments" WHERE organization_id = ${ids.orgA}`;
  assert.equal(countAfterRetry[0].count, countBeforeRetry.count + 1);
  const receipt = await db`SELECT appointment_id FROM "VisitorCheckInIdempotency" WHERE organization_id = ${ids.orgA} AND idempotency_key = ${key}`;
  assert.equal(receipt.length, 1);
});

test("expired receptionist OTP cannot be verified over HTTP", async () => {
  const sent = await request(`/api/v1/receptionist/visitors/${ids.secondVisitor}/otp/send`, { method: "POST", body: {} });
  assert.equal(sent.status, 200);
  const otp = latestOtp();
  await db`UPDATE "EmailOtp" SET expires_at = now() - interval '1 second' WHERE email = 'jordan@visitor.example.invalid'`;
  const expired = await request(`/api/v1/receptionist/visitors/${ids.secondVisitor}/otp/verify`, {
    method: "POST", body: { otp },
  });
  assert.equal(expired.status, 401);
});

test("real HTTP prescheduled lookup and arrival preserve pass ID and reject cross-tenant targets", async () => {
  const lookup = await request(`/api/v1/receptionist/appointments/lookup?reference=${ids.appointment}`);
  assert.equal(lookup.status, 200);
  assert.equal((await lookup.json()).data.pass_id, "VIS-SYNTHETIC-123");
  const foreign = await request(`/api/v1/receptionist/appointments/${ids.foreignAppointment}/otp/send`, { method: "POST", body: {} });
  assert.equal(foreign.status, 404);

  const send = await request(`/api/v1/receptionist/appointments/${ids.appointment}/otp/send`, { method: "POST", body: {} });
  assert.equal(send.status, 200);
  const otp = latestOtp();
  const wrongAppointmentOtp = await request(`/api/v1/receptionist/appointments/${ids.concurrentAppointment}/otp/verify`, {
    method: "POST", body: { otp },
  });
  assert.equal(wrongAppointmentOtp.status, 401);
  const key = crypto.randomUUID();
  const arrival = await request(`/api/v1/receptionist/appointments/${ids.appointment}/check-in`, {
    method: "POST",
    form: multipart({ visitor_otp: otp, is_laptop: "false", is_vehicle: "false" }),
    headers: { "Idempotency-Key": key },
  });
  assert.equal(arrival.status, 200, await arrival.clone().text());
  const [state] = await db`SELECT check_in, check_out, pass_id FROM "Appointments" WHERE id = ${ids.appointment} AND organization_id = ${ids.orgA}`;
  assert.ok(state.check_in);
  assert.equal(state.check_out, null);
  assert.equal(state.pass_id, "VIS-SYNTHETIC-123");
  const retry = await request(`/api/v1/receptionist/appointments/${ids.appointment}/check-in`, {
    method: "POST", form: multipart({ visitor_otp: otp, is_laptop: "false", is_vehicle: "false" }),
    headers: { "Idempotency-Key": key },
  });
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).data.idempotent_replay, true);
  const invalidState = await request(`/api/v1/receptionist/appointments/lookup?reference=${ids.appointment}`);
  assert.equal((await invalidState.json()).data.check_in_eligible, false);

  const foreignSend = await request(`/api/v1/receptionist/appointments/${ids.foreignAppointment}/otp/send`, {
    userId: ids.foreignAdmin, method: "POST", body: {},
  });
  assert.equal(foreignSend.status, 200);
  const foreignOtp = latestOtp();
  const foreignArrival = await request(`/api/v1/receptionist/appointments/${ids.foreignAppointment}/check-in`, {
    userId: ids.foreignAdmin,
    method: "POST",
    form: multipart({ visitor_otp: foreignOtp, is_laptop: "false", is_vehicle: "false" }),
    headers: { "Idempotency-Key": sharedIdempotencyKey },
  });
  assert.equal(foreignArrival.status, 200);
  const sharedKeyReceipts = await db`SELECT organization_id FROM "VisitorCheckInIdempotency"
    WHERE idempotency_key = ${sharedIdempotencyKey}::uuid ORDER BY organization_id`;
  assert.deepEqual(sharedKeyReceipts.map((row) => row.organization_id).sort(), [ids.orgA, ids.orgB].sort());

  const concurrentOtpSend = await request(`/api/v1/receptionist/appointments/${ids.concurrentAppointment}/otp/send`, { method: "POST", body: {} });
  assert.equal(concurrentOtpSend.status, 200);
  const concurrentOtp = latestOtp();
  const concurrentRequests = await Promise.all([
    request(`/api/v1/receptionist/appointments/${ids.concurrentAppointment}/check-in`, {
      method: "POST", form: multipart({ visitor_otp: concurrentOtp, is_laptop: "false", is_vehicle: "false" }),
      headers: { "Idempotency-Key": crypto.randomUUID() },
    }),
    request(`/api/v1/receptionist/appointments/${ids.concurrentAppointment}/check-in`, {
      method: "POST", form: multipart({ visitor_otp: concurrentOtp, is_laptop: "false", is_vehicle: "false" }),
      headers: { "Idempotency-Key": crypto.randomUUID() },
    }),
  ]);
  const statuses = concurrentRequests.map((response) => response.status).sort();
  assert.equal(statuses[0], 200);
  assert.ok([401, 409].includes(statuses[1]), `Expected second concurrent request to fail with 401 or 409, got ${statuses[1]}`);
  const [concurrentState] = await db`SELECT count(*)::int AS count FROM "Appointments"
    WHERE id = ${ids.concurrentAppointment} AND check_in IS NOT NULL`;
  assert.equal(concurrentState.count, 1);
});

test("inactive organization blocks protected lookup", async () => {
  await db`UPDATE "Organizations" SET is_active = false WHERE id = ${ids.orgA}`;
  const blocked = await request(`/api/v1/receptionist/visitors/search?search=alex`);
  assert.equal(blocked.status, 403);
  await db`UPDATE "Organizations" SET is_active = true WHERE id = ${ids.orgA}`;
});

test("real Playwright browser completes new, returning and prescheduled check-in against Express/PostgreSQL", async () => {
  // Earlier HTTP cases intentionally exercise a completed arrival. Reset only
  // this synthetic fixture row so the browser journey starts from approval.
  await db`UPDATE "Appointments" SET check_in = NULL, check_out = NULL, visitor_img = NULL
    WHERE id = ${ids.appointment} AND organization_id = ${ids.orgA}`;
  await db`DELETE FROM "EmailOtp" WHERE organization_id = ${ids.orgA}`;
  const { chromium } = await import(pathToFileURL(path.resolve("../client/node_modules/playwright/index.mjs")).href);
  const viteUrl = await startVite();
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 768, height: 1024 } });
    await context.route("**/*", async (route) => {
      const host = new URL(route.request().url()).host;
      if (host !== new URL(viteUrl).host && host !== new URL(baseUrl).host) return route.abort();
      return route.continue();
    });
    const page = await context.newPage();
    await installTestCamera(page);
    const observedRequests = [];
    page.on("request", (item) => observedRequests.push({ url: item.url(), method: item.method() }));
    const diagnosticCorrelationId = `returning-checkin-${crypto.randomUUID()}`;
    page.on("console", (message) => {
      if (message.type() === "error") console.error(`[returning-checkin-browser:${diagnosticCorrelationId}] console error: ${message.text()}`);
    });
    page.on("pageerror", (error) => console.error(`[returning-checkin-browser:${diagnosticCorrelationId}] page error: ${error.name}: ${error.message}`));
    page.on("requestfailed", (request) => {
      if (request.url().includes(`/api/v1/receptionist/visitors/${ids.visitor}/check-in`)) {
        console.error(`[returning-checkin-browser:${diagnosticCorrelationId}] request failed: ${request.method()} ${request.url()} ${request.failure()?.errorText ?? "unknown"}`);
      }
    });
    page.on("response", async (response) => {
      const request = response.request();
      if (request.method() !== "POST" || !request.url().includes(`/api/v1/receptionist/visitors/${ids.visitor}/check-in`)) return;
      let body = "[unavailable]";
      try {
        const json = await response.json();
        body = JSON.stringify({ status: json?.status, message: json?.message, error: json?.error?.name });
      } catch {
        body = "[non-json response]";
      }
      console.error(`[returning-checkin-browser:${diagnosticCorrelationId}] response: ${request.method()} ${request.url()} status=${response.status()} body=${body}`);
    });
    const capturePhoto = () => captureTestPhoto(page);
    const submitOtp = async (code) => {
      for (let digit = 0; digit < 6; digit += 1) {
        await page.getByLabel(`Verification code digit ${digit + 1} of 6`).fill(code[digit]);
      }
      await page.getByRole("button", { name: "Verify" }).click();
      await page.getByRole("status").filter({ hasText: /Visitor email verified|Email verified/ }).first().waitFor({ state: "visible" });
    };

    await page.goto(viteUrl);
    await page.getByLabel("Email").fill("admin@a.example.invalid");
    await page.getByLabel("Password").fill("SyntheticCheckinPass42!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL("**/org");
    await page.goto(`${viteUrl}/org/check-in`);
    await page.getByRole("heading", { name: "Check-in" }).waitFor({ state: "visible" });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "tablet layout should not overflow horizontally");
    await page.keyboard.press("Tab");
    assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), "BODY", "keyboard navigation should reach a visible control");

    await page.getByRole("tab", { name: "Returning Visitor" }).click();
    await page.getByLabel("Search by visitor name, phone, or visitor ID").fill("4155550199");
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByRole("button", { name: /Jordan Synthetic/ }).waitFor({ state: "visible" });
    assert.equal(await page.getByRole("button", { name: /Alex Synthetic/ }).count(), 1);
    assert.equal(await page.getByRole("button", { name: /Jordan Synthetic/ }).count(), 1, "shared phone matches must remain separate profiles");
    await page.getByRole("button", { name: /Alex Synthetic/ }).click();
    await page.getByRole("checkbox", { name: /I confirm the visitor in front of me/i }).check();
    await page.locator("#receptionist-platform-terms-checkbox").check();
    await page.getByRole("button", { name: "Send verification code" }).click();
    await page.getByText(/A code was sent to/).waitFor({ state: "visible" });
    await submitOtp(latestOtp());
    assert.equal(await page.getByRole("button", { name: "Complete check-in" }).isDisabled(), true, "photo remains mandatory after OTP verification");
    await capturePhoto();
    await page.getByLabel("Host to meet").fill("Synthetic Host");
    await page.getByRole("option", { name: /Synthetic Host/ }).click();
    await page.getByLabel("Purpose of visit").fill("Returning browser workflow");
    await page.evaluate(() => {
      window.__visitmiTestToastMessages = [];
      const collectToasts = () => {
        for (const toast of document.querySelectorAll("[data-sonner-toast]")) {
          const message = toast.textContent?.trim();
          if (message && !window.__visitmiTestToastMessages.includes(message)) {
            window.__visitmiTestToastMessages.push(message);
          }
        }
      };
      new MutationObserver(collectToasts).observe(document.body, {
        childList: true,
        characterData: true,
        subtree: true,
      });
      collectToasts();
    });
    const returningSubmit = page.getByRole("button", { name: "Complete check-in" });
    await returningSubmit.evaluate((button, correlationId) => {
      button.setAttribute("data-diagnostic-correlation-id", correlationId);
      button.click(); button.click();
    }, diagnosticCorrelationId);
    await page.waitForFunction(
      () => window.__visitmiTestToastMessages?.some((message) => message.includes("Returning visitor checked in.")),
      null,
      { timeout: 5000 },
    );
    assert.equal(observedRequests.filter((request) => request.method === "POST" && request.url.includes(`/api/v1/receptionist/visitors/${ids.visitor}/check-in`)).length, 1, "rapid double-click must submit one returning check-in");
    const [returningAppointment] = await db`SELECT check_in FROM "Appointments"
      WHERE visitor_id = ${ids.visitor} AND organization_id = ${ids.orgA}
      ORDER BY created_at DESC, id DESC LIMIT 1`;
    assert.ok(returningAppointment?.check_in, "successful browser check-in must persist arrival");
    await db`DELETE FROM "EmailOtp" WHERE organization_id = ${ids.orgA}`;

    await page.getByRole("tab", { name: "Prescheduled Visitor" }).click();
    await page.getByLabel("Visit pass ID").fill("VIS-SYNTHETIC-123");
    await page.getByRole("button", { name: "Find appointment" }).click();
    await page.getByText("Appointment:").waitFor({ state: "visible" });
    await page.getByRole("checkbox", { name: /I confirm the visitor in front of me/i }).check();
    await page.locator("#receptionist-platform-terms-checkbox").check();
    await page.getByRole("button", { name: "Send verification code" }).click();
    await page.getByText(/A code was sent to/).waitFor({ state: "visible" });
    await submitOtp(latestOtp());
    await capturePhoto();
    await page.getByRole("button", { name: "Complete check-in" }).click();
    await page.locator("[data-sonner-toast]").filter({ hasText: "Prescheduled visitor checked in." }).waitFor({ state: "visible" });
    const [prescheduledPass] = await db`SELECT pass_id FROM "Appointments" WHERE id = ${ids.appointment} AND organization_id = ${ids.orgA}`;
    assert.equal(prescheduledPass.pass_id, "VIS-SYNTHETIC-123", "arrival must preserve the existing pass ID");
    await page.getByLabel("Visit pass ID").fill("VIS-SYNTHETIC-123");
    await page.getByRole("button", { name: "Find appointment" }).click();
    await page.getByRole("alert").filter({ hasText: "This appointment cannot be checked in" }).waitFor({ state: "visible" });
    assert.equal(await page.getByRole("button", { name: "Complete check-in" }).isDisabled(), true, "an arrived appointment must be blocked on a fresh lookup");

    await page.getByRole("tab", { name: "New Visitor" }).click();
    await capturePhoto();
    await page.getByRole("combobox", { name: "Search and select a host" }).click();
    await page.getByLabel("Search by name, email, or phone…").fill("Synthetic Host");
    await page.getByRole("option", { name: /Synthetic Host/ }).click();
    await page.getByLabel("Purpose of visit").fill("New browser visitor workflow");
    await page.getByLabel("First Name").fill("New");
    await page.getByLabel("Last Name").fill("Browser");
    await page.getByLabel("Phone Number").fill("9876543210");
    await page.getByLabel("Email Address").fill("new.browser@example.invalid");
    await page.getByLabel("Company Name").fill("Browser Synthetic Co");
    await page.getByRole("button", { name: "Verify Email" }).click();
    await page.getByRole("group", { name: "Six-digit verification code" }).waitFor({ state: "visible" });
    await submitOtp(latestOtp());
    await page.locator("#walkin-platform-terms-checkbox").check();
    await page.getByRole("button", { name: "Create Appointment" }).click();
    await page.locator("[data-sonner-toast]").filter({ hasText: "Visitor check-in completed." }).waitFor({ state: "visible" });

    assert.ok(observedRequests.some((request) => request.url.includes("/api/v1/receptionist/visitors/search")));
    assert.ok(observedRequests.some((request) => request.url.includes("/api/v1/receptionist/appointments/lookup")));
    assert.ok(observedRequests.some((request) => request.url.includes("/api/v1/receptionist/appointments/") && request.url.endsWith("/check-in")));
    assert.ok(observedRequests.every((request) => [new URL(viteUrl).origin, new URL(baseUrl).origin].includes(new URL(request.url).origin)), "browser flow must not call external providers");
    const [createdVisitor] = await db`SELECT id FROM "Visitors" WHERE email = 'new.browser@example.invalid' AND organization_id = ${ids.orgA}`;
    assert.ok(createdVisitor, "the real new-visitor form should persist its synthetic visitor through Express");
    await context.close();
  } finally {
    await browser.close();
  }
});
