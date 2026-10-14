import test from "node:test";
import assert from "node:assert/strict";
import { logSafeError } from "../utils/safeLogger.js";

test("safe operational logging keeps diagnostic codes but omits messages and personal context", () => {
  const originalError = console.error;
  let logged = "";
  console.error = (...values) => { logged = values.map((value) => typeof value === "string" ? value : JSON.stringify(value)).join(" "); };
  try {
    const error = new Error("password=secret OTP=123456 visitor@example.invalid");
    error.code = "23505";
    logSafeError("db_write_failed", error, {
      operation: "insert_record",
      method: "POST",
      route: "/api/v1/example",
      email: "visitor@example.invalid",
      token: "private-token",
    });
  } finally {
    console.error = originalError;
  }
  assert.match(logged, /23505/);
  assert.match(logged, /db_write_failed/);
  assert.doesNotMatch(logged, /secret|123456|visitor@example\.invalid|private-token/);
});
