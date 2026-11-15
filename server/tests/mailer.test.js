import test from "node:test";
import assert from "node:assert/strict";
import { buildVerificationCodeMessage } from "../utils/mailer.js";

const purposes = ["email_login", "password_reset", "visitor_check_in", "employee_preschedule"];

test("verification email messages include plain text and HTML with the same code", () => {
  for (const purpose of purposes) {
    const message = buildVerificationCodeMessage("012345", purpose);
    assert.ok(message.subject.includes("Visit MI"));
    assert.match(message.text, /012345/);
    assert.match(message.html, /012345/);
    assert.match(message.text, /5 minutes/);
    assert.match(message.html, /5 minutes/);
  }
});

test("verification email messages reject unsupported purposes and malformed codes", () => {
  assert.throws(() => buildVerificationCodeMessage("12345", "email_login"), TypeError);
  assert.throws(() => buildVerificationCodeMessage("123456", "unknown"), TypeError);
});
