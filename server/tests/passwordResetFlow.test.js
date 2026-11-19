import test from "node:test";
import assert from "node:assert/strict";
import { validationResult } from "express-validator";
import {
  generatePasswordResetToken,
  OTP_TTL_SECONDS,
  PASSWORD_RESET_LINK_TTL_SECONDS,
} from "../services/emailOtp.service.js";
import { buildPasswordResetLinkMessage } from "../utils/mailer.js";
import { resetPassValidation } from "../validations/authValidations.js";

const validateBody = async (rules, body) => {
  const req = { body, params: {}, query: {}, headers: {} };
  for (const rule of rules) {
    await rule.run(req);
  }
  return validationResult(req).array();
};

test("generatePasswordResetToken produces 43-character base64url random tokens", () => {
  const tokens = new Set();
  for (let i = 0; i < 50; i++) {
    const token = generatePasswordResetToken();
    assert.equal(token.length, 43);
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    tokens.add(token);
  }
  // All generated tokens must be distinct
  assert.equal(tokens.size, 50);
});

test("buildPasswordResetLinkMessage embeds token in URL and specifies 15-minute expiration", () => {
  const token = generatePasswordResetToken();
  const message = buildPasswordResetLinkMessage(token);

  assert.equal(message.subject, "Reset your Visit MI password");
  assert.match(message.text, /15 minutes/);
  assert.match(message.html, /15 minutes/);
  assert.match(message.text, new RegExp(`token=${token}`));
  assert.match(message.html, new RegExp(`token=${token}`));

  // Rejects invalid tokens
  assert.throws(() => buildPasswordResetLinkMessage("too-short"), TypeError);
  assert.throws(() => buildPasswordResetLinkMessage(""), TypeError);
  assert.throws(() => buildPasswordResetLinkMessage(null), TypeError);
  assert.throws(() => buildPasswordResetLinkMessage("a".repeat(44)), TypeError);
});

test("reset link TTL is 15 minutes while numeric OTP TTL remains 5 minutes", () => {
  assert.equal(PASSWORD_RESET_LINK_TTL_SECONDS, 15 * 60);
  assert.equal(OTP_TTL_SECONDS, 5 * 60);
});

test("resetPassValidation accepts well-formed token and compliant passwords", async () => {
  const token = generatePasswordResetToken();
  const errors = await validateBody(resetPassValidation, {
    token,
    newPassword: "StrongPassword123!",
    confirmPassword: "StrongPassword123!",
  });
  assert.deepEqual(errors, []);
});

test("resetPassValidation rejects malformed or tampered reset tokens", async () => {
  const shortTokenErrors = await validateBody(resetPassValidation, {
    token: "short_token",
    newPassword: "StrongPassword123!",
    confirmPassword: "StrongPassword123!",
  });
  assert.ok(
    shortTokenErrors.some((e) =>
      e.msg.includes("This reset link is invalid or expired. Request a new one.")
    ),
    "Should reject tokens of invalid length"
  );

  const specialCharErrors = await validateBody(resetPassValidation, {
    token: "A".repeat(42) + "$",
    newPassword: "StrongPassword123!",
    confirmPassword: "StrongPassword123!",
  });
  assert.ok(
    specialCharErrors.some((e) =>
      e.msg.includes("This reset link is invalid or expired. Request a new one.")
    ),
    "Should reject non-base64url characters"
  );
});

test("resetPassValidation rejects confirmation mismatch", async () => {
  const token = generatePasswordResetToken();
  const errors = await validateBody(resetPassValidation, {
    token,
    newPassword: "StrongPassword123!",
    confirmPassword: "DifferentPassword123!",
  });
  assert.ok(
    errors.some((e) => e.msg === "Passwords do not match"),
    "Should catch password mismatch"
  );
});

test("resetPassValidation enforces strong password policy rules", async () => {
  const token = generatePasswordResetToken();

  // No uppercase
  const noUpper = await validateBody(resetPassValidation, {
    token,
    newPassword: "weakpassword123!",
    confirmPassword: "weakpassword123!",
  });
  assert.ok(noUpper.length > 0, "Requires uppercase");

  // No number
  const noNumber = await validateBody(resetPassValidation, {
    token,
    newPassword: "WeakPassword!",
    confirmPassword: "WeakPassword!",
  });
  assert.ok(noNumber.length > 0, "Requires number");

  // No special char
  const noSpecial = await validateBody(resetPassValidation, {
    token,
    newPassword: "WeakPassword123",
    confirmPassword: "WeakPassword123",
  });
  assert.ok(noSpecial.length > 0, "Requires special character");

  // Too short (< 8 chars)
  const tooShort = await validateBody(resetPassValidation, {
    token,
    newPassword: "Sh1!",
    confirmPassword: "Sh1!",
  });
  assert.ok(tooShort.length > 0, "Requires at least 8 chars");
});
