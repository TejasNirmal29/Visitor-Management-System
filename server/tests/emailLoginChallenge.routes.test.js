import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";

// Import the real auth router with inert local DB settings. These cases are
// expected to be rejected before any database or mail access occurs.
process.env.NODE_ENV = "test";
process.env.POSTGRES_HOST = "127.0.0.1";
process.env.POSTGRES_PORT = "5432";
process.env.POSTGRES_DB = "visitmi_mfa_route_test";
process.env.POSTGRES_USER = "visitmi_test";
process.env.POSTGRES_PASSWORD = "synthetic-test-only";
process.env.JWT_SECRET = "synthetic-route-test-secret-at-least-32-bytes";

const { default: authRoutes } = await import("../routers/authRoutes.js");
const app = express();
const post = async (path, body) => {
  const req = Object.assign(Object.create(express.request), {
    app,
    baseUrl: "",
    originalUrl: path,
    url: path,
    method: "POST",
    headers: { host: "localhost", "content-type": "application/json" },
    body,
    params: {},
  });
  const res = Object.assign(Object.create(express.response), {
    app,
    locals: {},
    statusCode: 200,
    headers: {},
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    cookie(name, value) { this.headers["set-cookie"] = `${name}=${value}`; return this; },
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    getHeader(name) { return this.headers[name.toLowerCase()]; },
  });
  await new Promise((resolve) => authRoutes.handle(req, res, (error) => {
    if (error) {
      res.status(error.statusCode || 500).json({ message: error.message });
    }
    resolve();
  }));
  return {
    status: res.statusCode,
    body: res.body,
    headers: { get: (name) => res.headers[name.toLowerCase()] ?? null },
  };
};

test("real email-login routes reject OTP send/verify without password proof", async () => {
  const send = await post("/send-otp", {
    email: "synthetic@example.invalid",
    type: "verification",
  });
  assert.equal(send.status, 401);
  assert.equal(send.headers.get("set-cookie"), null);

  const verify = await post("/verify-otp", {
    email: "synthetic@example.invalid",
    otp: "123456",
  });
  assert.equal(verify.status, 401);
  assert.equal(verify.headers.get("set-cookie"), null);
});

test("real email-login routes reject forged, wrong-purpose and email-mismatched challenges", async () => {
  const forged = await post("/verify-otp", {
    email: "synthetic@example.invalid",
    otp: "123456",
    loginToken: "demo-login-token",
  });
  assert.equal(forged.status, 401);
  assert.equal(forged.headers.get("set-cookie"), null);

  const totpToken = jwt.sign(
    { userId: "00000000-0000-4000-8000-000000000001", purpose: "2fa" },
    process.env.JWT_SECRET,
    { expiresIn: "5m" },
  );
  const wrongPurpose = await post("/send-otp", {
    email: "synthetic@example.invalid",
    loginToken: totpToken,
  });
  assert.equal(wrongPurpose.status, 401);
  assert.equal(wrongPurpose.headers.get("set-cookie"), null);

  const { createEmailLoginChallenge } = await import("../utils/emailLoginChallenge.js");
  const validProofForAnotherEmail = createEmailLoginChallenge({
    id: "00000000-0000-4000-8000-000000000001",
    email: "owner@example.invalid",
    organization_id: "00000000-0000-4000-8000-000000000002",
  });
  const mismatchedEmail = await post("/verify-otp", {
    email: "synthetic@example.invalid",
    otp: "123456",
    loginToken: validProofForAnotherEmail,
  });
  assert.equal(mismatchedEmail.status, 401);
  assert.equal(mismatchedEmail.headers.get("set-cookie"), null);
});

test("real TOTP login route rejects non-opaque legacy tokens without issuing a session", async () => {
  const response = await post("/login/verify", {
    loginToken: "demo-login-token",
    otp: "123456",
  });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("set-cookie"), null);
});
