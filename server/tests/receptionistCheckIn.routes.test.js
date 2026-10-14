import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { authorize } from "../middlewares/authoriseRoleMiddleware.js";

test("receptionist check-in API routes authenticate staff and keep OTP/photo gates in the route chain", async () => {
  const routes = await fs.readFile(new URL("../routers/receptionistRoutes.js", import.meta.url), "utf8");
  const application = await fs.readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.match(routes, /router\.get\("\/visitors\/search", protect, staffCheckInRoles, searchReceptionistVisitors\)/);
  assert.match(routes, /router\.get\("\/appointments\/lookup", protect, staffCheckInRoles, referenceQuery, validate, lookupPrescheduledAppointment\)/);
  assert.match(routes, /"\/visitors\/:visitor_id\/check-in"[\s\S]*?protect[\s\S]*?staffCheckInRoles[\s\S]*?uploadVisitorPhoto[\s\S]*?validateVisitorPhotoSignature[\s\S]*?requireVisitorPhoto[\s\S]*?prepareProfileCheckIn[\s\S]*?checkInValidations[\s\S]*?checkIn/);
  assert.match(routes, /"\/appointments\/:appointment_id\/check-in"[\s\S]*?protect[\s\S]*?staffCheckInRoles[\s\S]*?uploadVisitorPhoto[\s\S]*?validateVisitorPhotoSignature[\s\S]*?requireVisitorPhoto[\s\S]*?prescheduledCheckInBody[\s\S]*?checkInPrescheduledAppointment/);
  assert.match(application, /receptionistLookupLimiter/);
  assert.match(application, /receptionist\/visitors\/:visitor_id\/otp\/send[\s\S]*otpSendLimiter/);
  assert.match(application, /receptionist\/appointments\/:appointment_id\/otp\/verify[\s\S]*otpVerifyLimiter/);
});

test("receptionist role passes the staff check-in gate while public visitor roles are denied", async () => {
  const gate = authorize("admin", "user", "receptionist");
  const runGate = (role) => new Promise((resolve, reject) => {
    const req = { user: { role } };
    const res = {
      statusCode: null,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; resolve({ statusCode: this.statusCode, body: this.body, allowed: false }); },
    };
    gate(req, res, (error) => error ? reject(error) : resolve({ allowed: true }));
  });
  assert.deepEqual(await runGate("receptionist"), { allowed: true });
  const denied = await runGate("visitor");
  assert.equal(denied.allowed, false);
  assert.equal(denied.statusCode, 403);
});
