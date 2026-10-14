import test from "node:test";
import assert from "node:assert/strict";
import { validationResult } from "express-validator";
import { changePassValidation, registerValidation, resetPassValidation } from "../validations/authValidations.js";

const validateBody = async (validators, body) => {
  const req = { body };
  for (const validation of validators) await validation.run(req);
  return validationResult(req).array().map((error) => error.msg);
};

test("change-password API uses the shared 8–128 uppercase, number and special-character policy", async () => {
  assert.deepEqual(await validateBody(changePassValidation, { old_pass: "CurrentPass1!", new_pass: "NewPass2!" }), []);
  for (const password of ["Short1!", "NoDigit!", "NoSpecial2", "lowercase2!"]) {
    assert.ok((await validateBody(changePassValidation, { old_pass: "CurrentPass1!", new_pass: password }))
      .some((message) => /8–128 characters/i.test(message)), `expected policy failure for ${password}`);
  }
});

test("password reset uses the same policy and reports confirmation mismatch separately", async () => {
  const validBase = { email: "user@example.invalid", newPassword: "NewPass2!", confirmPassword: "NewPass2!" };
  assert.deepEqual(await validateBody(resetPassValidation, validBase), []);
  assert.ok((await validateBody(resetPassValidation, { ...validBase, newPassword: "NoDigit!", confirmPassword: "NoDigit!" }))
    .some((message) => /8–128 characters/i.test(message)));
  assert.ok((await validateBody(resetPassValidation, { ...validBase, confirmPassword: "Different2!" }))
    .some((message) => /passwords do not match/i.test(message)));
});

test("account registration applies the same password policy without changing sign-in compatibility", async () => {
  const validBase = {
    first_name: "Synthetic", last_name: "User", email: "user@example.invalid",
    password: "NewPass2!", role: "super_admin", phone: "9876543210",
  };
  assert.deepEqual(await validateBody(registerValidation, validBase), []);
  assert.ok((await validateBody(registerValidation, { ...validBase, password: "Simple6" }))
    .some((message) => /8–128 characters/i.test(message)));
});
