import test from "node:test";
import assert from "node:assert/strict";
import { createCsrfProtection } from "../middlewares/csrfProtection.js";

const middleware = createCsrfProtection(["https://visitmi.example", "http://localhost:5173"]);

const run = (overrides = {}) => {
  let nextCalled = false;
  let response;
  const req = {
    method: "POST",
    cookies: { token: "authenticated-cookie" },
    get(name) {
      return overrides.headers?.[name.toLowerCase()] ?? null;
    },
    ...overrides,
  };
  const res = {
    status(code) { response = { status: code }; return this; },
    json(body) { response.body = body; return this; },
  };
  middleware(req, res, () => { nextCalled = true; });
  return { nextCalled, response };
};

test("allows authenticated browser mutations from configured origins", () => {
  const result = run({ headers: { origin: "https://visitmi.example", "sec-fetch-site": "same-origin" } });
  assert.equal(result.nextCalled, true);
  assert.equal(result.response, undefined);
});

test("rejects cross-origin and origin-less cookie-authenticated mutations", () => {
  for (const headers of [
    { origin: "https://attacker.example", "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-origin" },
    { origin: "null" },
  ]) {
    const result = run({ headers });
    assert.equal(result.nextCalled, false);
    assert.equal(result.response.status, 403);
  }
});

test("does not block safe requests or public mutation workflows without an auth cookie", () => {
  assert.equal(run({ method: "GET", headers: {} }).nextCalled, true);
  assert.equal(run({ cookies: {}, headers: {} }).nextCalled, true);
  assert.equal(run({ cookies: {}, headers: { origin: "https://attacker.example" } }).response.status, 403);
});
