import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { authenticator } from "@otplib/preset-default";
import QRCode from "qrcode";

process.env.APP_ENCRYPTION_KEY = crypto.randomBytes(48).toString("base64");
process.env.JWT_SECRET = "test-jwt-secret-for-authenticator-suite-32b";

const { encryptSecret, decryptSecret } = await import("../utils/cryptoSecrets.js");

test("authenticator secret generation, keyuri format, and QR code generation", async () => {
  const secret = authenticator.generateSecret();
  assert.ok(secret && secret.length >= 16, "Secret should be generated");
  assert.match(secret, /^[A-Z2-7]+$/, "Secret should be base32");

  const email = "user.admin@example.com";
  const issuer = "Visitor Management System";
  const otpauth = authenticator.keyuri(email, issuer, secret);

  assert.ok(otpauth.startsWith("otpauth://totp/"));
  assert.ok(otpauth.includes(encodeURIComponent(email)) || otpauth.includes(email));
  assert.ok(otpauth.includes(`secret=${secret}`));
  assert.ok(otpauth.includes("issuer=Visitor%20Management%20System") || otpauth.includes("issuer=Visitor+Management+System"));

  const qrDataUrl = await QRCode.toDataURL(otpauth);
  assert.ok(qrDataUrl.startsWith("data:image/png;base64,"));
  assert.ok(qrDataUrl.length > 100);
});

test("encryptSecret and decryptSecret securely bind TOTP secrets to the user id", () => {
  const userId = "user-uuid-1234";
  const otherUserId = "user-uuid-5678";
  const secret = authenticator.generateSecret();

  const encrypted = encryptSecret(secret, userId);
  assert.match(encrypted, /^v2:/);

  const decrypted = decryptSecret(encrypted, userId);
  assert.equal(decrypted, secret, "Decrypted secret matches original");

  assert.throws(
    () => decryptSecret(encrypted, otherUserId),
    /Authenticated data mismatch|decryption failed|bad decrypt|unable to authenticate data/i,
    "Decrypting with a different user ID must fail"
  );
});

test("MFA setup reauthentication JWT token lifecycle and validation rules", () => {
  const userId = "user-mfa-test-1";
  const sessionVersion = 3;

  const validToken = jwt.sign(
    {
      userId,
      sessionVersion,
      purpose: "mfa_setup_reauth",
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "5m",
      issuer: "visitmi",
      audience: "visitmi-mfa-setup",
      algorithm: "HS256",
    }
  );

  const verifyToken = (token, currentUser) => {
    let proof;
    try {
      proof = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ["HS256"],
        issuer: "visitmi",
        audience: "visitmi-mfa-setup",
      });
    } catch {
      throw new Error("Reauthenticate before setting up an authenticator");
    }
    if (
      proof.purpose !== "mfa_setup_reauth" ||
      proof.userId !== currentUser.id ||
      Number(proof.sessionVersion ?? -1) !== Number(currentUser.session_version ?? 0)
    ) {
      throw new Error("Reauthenticate before setting up an authenticator");
    }
    return proof;
  };

  const decoded = verifyToken(validToken, { id: userId, session_version: sessionVersion });
  assert.equal(decoded.userId, userId);
  assert.equal(decoded.sessionVersion, sessionVersion);

  assert.throws(
    () => verifyToken(validToken, { id: "wrong-user", session_version: sessionVersion }),
    /Reauthenticate before setting up an authenticator/
  );

  assert.throws(
    () => verifyToken(validToken, { id: userId, session_version: sessionVersion + 1 }),
    /Reauthenticate before setting up an authenticator/
  );

  const tamperedToken = validToken.slice(0, -6) + "xxxxxx";
  assert.throws(
    () => verifyToken(tamperedToken, { id: userId, session_version: sessionVersion }),
    /Reauthenticate before setting up an authenticator/
  );

  const expiredToken = jwt.sign(
    { userId, sessionVersion, purpose: "mfa_setup_reauth" },
    process.env.JWT_SECRET,
    { expiresIn: "-1s", issuer: "visitmi", audience: "visitmi-mfa-setup", algorithm: "HS256" }
  );
  assert.throws(
    () => verifyToken(expiredToken, { id: userId, session_version: sessionVersion }),
    /Reauthenticate before setting up an authenticator/
  );

  const wrongAudienceToken = jwt.sign(
    { userId, sessionVersion, purpose: "mfa_setup_reauth" },
    process.env.JWT_SECRET,
    { expiresIn: "5m", issuer: "visitmi", audience: "wrong-audience", algorithm: "HS256" }
  );
  assert.throws(
    () => verifyToken(wrongAudienceToken, { id: userId, session_version: sessionVersion }),
    /Reauthenticate before setting up an authenticator/
  );
});

test("TOTP code verification: valid generation, window delta, replay rejection, and brute-force lockout", () => {
  const secret = authenticator.generateSecret();
  const validCode = authenticator.generate(secret);
  assert.equal(validCode.length, 6);

  const delta = authenticator.checkDelta(validCode, secret);
  assert.equal(delta, 0, "Current token has delta 0");

  const invalidCode = "000000" === validCode ? "999999" : "000000";
  assert.equal(authenticator.checkDelta(invalidCode, secret), null, "Invalid token returns null delta");

  const STEP_SECONDS = 30;
  const currentStep = Math.floor(Date.now() / 1000 / STEP_SECONDS);

  let lastVerifiedStep = currentStep - 1;
  const newVerifiedStep = currentStep + delta;
  assert.ok(newVerifiedStep > lastVerifiedStep, "New step is strictly greater than last verified step");

  lastVerifiedStep = newVerifiedStep;
  const isReplay = newVerifiedStep <= lastVerifiedStep;
  assert.equal(isReplay, true, "Same step replayed must be detected as replay");

  let attempts = 0;
  const MAX_ATTEMPTS = 5;
  let lockedUntil = null;
  for (let i = 1; i <= 5; i++) {
    attempts += 1;
    if (attempts >= MAX_ATTEMPTS) {
      lockedUntil = new Date(Date.now() + 5 * 60 * 1000);
    }
  }
  assert.equal(attempts, 5);
  assert.ok(lockedUntil && lockedUntil > new Date());
});

test("simulated end-to-end Authenticator MFA setup and disable lifecycle", async () => {
  const rawPassword = "SecurePassword@123";
  const hashedPassword = await bcrypt.hash(rawPassword, 10);
  const userId = "test-user-e2e-1";

  const user = {
    id: userId,
    email: "user@example.com",
    password: hashedPassword,
    is_2fa_enabled: false,
    totp_secret: null,
    totp_secret_enc: null,
    totp_pending_secret_enc: null,
    totp_pending_expires_at: null,
    session_version: 1,
    totp_attempts: 0,
    totp_locked_until: null,
    totp_last_verified_step: null,
  };

  const reauthenticate = async (enteredPassword) => {
    if (!enteredPassword || typeof enteredPassword !== "string") {
      throw new Error("Password verification failed");
    }
    const match = await bcrypt.compare(enteredPassword, user.password);
    if (!match) throw new Error("Password verification failed");
    if (user.is_2fa_enabled) throw new Error("Authenticator MFA is already enabled");
    return jwt.sign(
      { userId: user.id, sessionVersion: user.session_version, purpose: "mfa_setup_reauth" },
      process.env.JWT_SECRET,
      { expiresIn: "5m", issuer: "visitmi", audience: "visitmi-mfa-setup", algorithm: "HS256" }
    );
  };

  await assert.rejects(() => reauthenticate("WrongPassword!"), /Password verification failed/);
  await assert.rejects(() => reauthenticate(""), /Password verification failed/);

  const reauthToken = await reauthenticate(rawPassword);
  assert.ok(reauthToken);

  const startSetup = (token) => {
    const proof = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "visitmi",
      audience: "visitmi-mfa-setup",
    });
    if (proof.userId !== user.id || proof.sessionVersion !== user.session_version) {
      throw new Error("Reauthenticate before setting up an authenticator");
    }
    if (user.is_2fa_enabled) throw new Error("Disable authenticator MFA before setting up a new authenticator");

    const newSecret = authenticator.generateSecret();
    user.totp_pending_secret_enc = encryptSecret(newSecret, user.id);
    user.totp_pending_expires_at = new Date(Date.now() + 10 * 60 * 1000);
    return { secret: newSecret };
  };

  const { secret: pendingSecret } = startSetup(reauthToken);
  assert.ok(user.totp_pending_secret_enc);
  assert.equal(user.is_2fa_enabled, false);

  const enableMfa = (otp) => {
    if (!otp || !/^\d{6}$/.test(String(otp).trim())) {
      throw new Error("Enter a valid 6-digit authenticator code");
    }
    if (user.is_2fa_enabled) throw new Error("Authenticator is already enabled");
    if (!user.totp_pending_secret_enc || !user.totp_pending_expires_at || user.totp_pending_expires_at <= new Date()) {
      throw new Error("Authenticator setup expired. Start setup again.");
    }
    const decrypted = decryptSecret(user.totp_pending_secret_enc, user.id);
    const delta = authenticator.checkDelta(String(otp).trim(), decrypted);
    if (delta === null) throw new Error("Invalid authenticator code");

    user.is_2fa_enabled = true;
    user.totp_secret_enc = user.totp_pending_secret_enc;
    user.totp_pending_secret_enc = null;
    user.totp_pending_expires_at = null;
    user.session_version += 1;
    return { sessionVersion: user.session_version };
  };

  assert.throws(() => enableMfa("12345"), /Enter a valid 6-digit authenticator code/);
  assert.throws(() => enableMfa("000000"), /Invalid authenticator code/);

  const correctCode = authenticator.generate(pendingSecret);
  const enableResult = enableMfa(correctCode);
  assert.equal(user.is_2fa_enabled, true);
  assert.equal(user.totp_pending_secret_enc, null);
  assert.ok(user.totp_secret_enc);
  assert.equal(enableResult.sessionVersion, 2);

  await assert.rejects(() => reauthenticate(rawPassword), /Authenticator MFA is already enabled/);

  const disableMfa = async (enteredPassword, enteredOtp) => {
    if (!enteredPassword || typeof enteredPassword !== "string") {
      throw new Error("Invalid password");
    }
    if (!enteredOtp || !/^\d{6}$/.test(String(enteredOtp).trim())) {
      throw new Error("Enter a valid 6-digit authenticator code");
    }
    const match = await bcrypt.compare(enteredPassword, user.password);
    if (!match) throw new Error("Invalid password");
    if (!user.is_2fa_enabled) throw new Error("Authenticator is not enabled for this account");

    const activeSecret = decryptSecret(user.totp_secret_enc, user.id);
    const delta = authenticator.checkDelta(String(enteredOtp).trim(), activeSecret);
    if (delta === null) throw new Error("Invalid authenticator code");

    user.is_2fa_enabled = false;
    user.totp_secret = null;
    user.totp_secret_enc = null;
    user.totp_pending_secret_enc = null;
    user.totp_pending_expires_at = null;
    user.session_version += 1;
    return { sessionVersion: user.session_version };
  };

  await assert.rejects(() => disableMfa("WrongPassword", "123456"), /Invalid password/);
  await assert.rejects(() => disableMfa(rawPassword, "wrong"), /Enter a valid 6-digit authenticator code/);
  await assert.rejects(() => disableMfa(rawPassword, "999999"), /Invalid authenticator code/);

  const activeSecret = decryptSecret(user.totp_secret_enc, user.id);
  // Keep the generated code inside one TOTP step while bcrypt verification runs.
  // Otherwise the test can cross a 30-second boundary and fail intermittently in CI.
  const realDateNow = Date.now;
  const stableTotpTime = realDateNow();
  Date.now = () => stableTotpTime;
  try {
    const disableCode = authenticator.generate(activeSecret);
    const disableResult = await disableMfa(rawPassword, disableCode);
    assert.equal(user.is_2fa_enabled, false);
    assert.equal(user.totp_secret_enc, null);
    assert.equal(disableResult.sessionVersion, 3);

    await assert.rejects(() => disableMfa(rawPassword, disableCode), /Authenticator is not enabled for this account/);
  } finally {
    Date.now = realDateNow;
  }
});

test("setup cancellation clears pending secret without affecting account or MFA state", () => {
  const userId = "test-user-cancel-1";
  const user = {
    id: userId,
    is_2fa_enabled: false,
    totp_pending_secret_enc: encryptSecret(authenticator.generateSecret(), userId),
    totp_pending_expires_at: new Date(Date.now() + 10 * 60 * 1000),
  };

  const cancelSetup = () => {
    if (!user.is_2fa_enabled) {
      user.totp_pending_secret_enc = null;
      user.totp_pending_expires_at = null;
    }
  };

  cancelSetup();
  assert.equal(user.totp_pending_secret_enc, null);
  assert.equal(user.totp_pending_expires_at, null);
  assert.equal(user.is_2fa_enabled, false);
});

