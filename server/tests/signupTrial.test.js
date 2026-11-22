import test from "node:test";
import assert from "node:assert/strict";
import { startSignupTrialValidation } from "../validations/saasSignupValidations.js";
import { getPasswordPolicyError } from "../utils/passwordPolicy.js";

test("trial signup validation checks enforce standard requirements", () => {
  assert.ok(Array.isArray(startSignupTrialValidation));
  assert.ok(startSignupTrialValidation.length >= 15);
});

test("trial signup password policy enforces security standards", () => {
  assert.equal(getPasswordPolicyError("ValidPass1!"), null);
  assert.ok(getPasswordPolicyError("short1!") !== null);
  assert.ok(getPasswordPolicyError("alllowercase1!") !== null);
  assert.ok(getPasswordPolicyError("NoNumber!") !== null);
  assert.ok(getPasswordPolicyError("NoSpecialChar123") !== null);
});
