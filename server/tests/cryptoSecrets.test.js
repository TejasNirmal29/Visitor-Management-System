import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.APP_ENCRYPTION_KEY = crypto.randomBytes(48).toString("base64");
const { encryptSecret, decryptSecret } = await import("../utils/cryptoSecrets.js");

test("new stored credentials are v2 authenticated and bound to their row", () => {
  const encrypted = encryptSecret("refresh-token-value", "user-123");
  assert.match(encrypted, /^v2:/);
  assert.equal(decryptSecret(encrypted, "user-123"), "refresh-token-value");
  assert.throws(() => decryptSecret(encrypted, "user-456"));
});

test("v1 credentials written without AAD remain decryptable for rollback migration", () => {
  const key = crypto.createHash("sha256").update(process.env.APP_ENCRYPTION_KEY).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update("legacy-token", "utf8"), cipher.final()]);
  const v1 = `v1:${iv.toString("base64")}:${ciphertext.toString("base64")}:${cipher.getAuthTag().toString("base64")}`;
  assert.equal(decryptSecret(v1, "user-123"), "legacy-token");
});

test("unknown ciphertext versions fail closed while legacy cleartext remains readable during backfill", () => {
  assert.throws(() => decryptSecret("v3:unknown"), /Unsupported encrypted secret version/);
  assert.equal(decryptSecret("legacy-cleartext", "user-123"), "legacy-cleartext");
});
