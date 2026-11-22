import test from "node:test";
import assert from "node:assert/strict";
import { normalizePersonName, normalizeIndianPhone } from "../utils/staffValidation.js";
import { normalizeEmployeeVehicle } from "../utils/employeeVehicleValidation.js";
import { organizationAdminOnly } from "../middlewares/organizationAdminOnly.js";

test("staff names accept human names and reject digits or punctuation-only values", () => {
  assert.equal(normalizePersonName("  Asha  ", "First name"), "Asha");
  assert.equal(normalizePersonName("Mary-Jane", "First name"), "Mary-Jane");
  assert.equal(normalizePersonName("O'Neil", "Last name"), "O'Neil");
  for (const invalid of ["1234", "@@@", "A", "Name_One"]) {
    assert.throws(() => normalizePersonName(invalid, "First name"), { statusCode: 400 });
  }
});

test("staff phone numbers normalize both Indian and international formats and reject invalid values", () => {
  assert.equal(normalizeIndianPhone("+91 98765-43210"), "9876543210");
  assert.equal(normalizeIndianPhone("9876543210"), "9876543210");
  assert.equal(normalizeIndianPhone("+1 (202) 555-0123"), "12025550123");
  assert.equal(normalizeIndianPhone("+44 7911 123456"), "447911123456");
  assert.equal(normalizeIndianPhone("+971 50 123 4567"), "971501234567");
  for (const invalid of ["98765", "123456", "98765abc10", "1234567890123456", ""]) {
    assert.throws(() => normalizeIndianPhone(invalid), { statusCode: 400 });
  }
});

test("employee vehicle registrations validate and normalize before persistence", () => {
  assert.equal(normalizeEmployeeVehicle({ vehicle_number: "ka 01 ab 1234" }).vehicle_number, "KA01AB1234");
  assert.equal(normalizeEmployeeVehicle({ vehicle_number: "22 bh 1234 aa" }).vehicle_number, "22BH1234AA");
  for (const invalid of ["1", "KA01AB12@@", "NOT A PLATE"]) {
    assert.throws(() => normalizeEmployeeVehicle({ vehicle_number: invalid }), { statusCode: 400 });
  }
});

test("organization admin mutation policy allows admins and rejects other roles", async () => {
  const invoke = async (role) => {
    const response = {
      statusCode: 200,
      body: undefined,
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };
    let nextCalled = false;
    await organizationAdminOnly({ user: { role } }, response, () => { nextCalled = true; });
    return { response, nextCalled };
  };
  const allowed = await invoke("admin");
  assert.equal(allowed.nextCalled, true);
  const denied = await invoke("user");
  assert.equal(denied.nextCalled, false);
  assert.equal(denied.response.statusCode, 403);
  assert.match(denied.response.body.message, /permission/i);
});
