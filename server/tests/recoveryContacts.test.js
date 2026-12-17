import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { authenticator } from "@otplib/preset-default";
import sql from "../db/database.js";
import { getRecoveryContacts, sendRecoveryContactOtp, verifyRecoveryContactOtp } from "../services/recoveryContact.service.js";
import { requestPasswordRecovery, createBackupCodes, regenerateBackupCodes } from "../services/accountRecoverySecurity.service.js";
import { getMeService, resetPasswordService } from "../services/auth.service.js";
import { issueTotpLoginChallenge } from "../services/totpLoginChallenge.service.js";
import { loginWithBackupCode, requestMfaRecovery, approveMfaRecovery } from "../services/mfaRecovery.service.js";

test("secure account recovery lifecycle", async t => {
  const url = process.env.POSTGRES_URL ? new URL(process.env.POSTGRES_URL) : null;
  const host = process.env.POSTGRES_HOST || process.env.DB_HOST || url?.hostname;
  const database = process.env.POSTGRES_DB || process.env.DB_NAME || url?.pathname.slice(1);
  assert.equal(process.env.NODE_ENV, "test", "Recovery tests require NODE_ENV=test");
  assert.ok(["localhost", "127.0.0.1", "::1"].includes(host) &&
    /^(visitmi_fresh_ci_|visitmi_recovery_test$)/.test(database ?? ""),
    "Recovery tests require an explicitly named local disposable database");
  const tag = randomUUID();
  const password = "CurrentPass123!";
  const hash = await bcrypt.hash(password, 10);
  const [plan] = await sql`SELECT id FROM "Plans" WHERE is_active = true LIMIT 1`;
  assert.ok(plan, "test database needs an active plan");
  const orgs = [];
  const users = [];
  const addresses = [];
  const makeOrg = async suffix => {
    const [org] = await sql`INSERT INTO "Organizations" (name, slug, is_active, plan_id)
      VALUES (${suffix}, ${tag + suffix}, true, ${plan.id}) RETURNING id`;
    orgs.push(org.id); return org.id;
  };
  const makeUser = async (suffix, org, role = "user") => {
    const email = suffix + "." + tag + "@example.test"; addresses.push(email);
    const [user] = await sql`INSERT INTO "Users" (first_name, last_name, email, password, role, organization_id, is_active)
      VALUES ('Test', ${suffix}, ${email}, ${hash}, ${role}, ${org}, true) RETURNING *`;
    users.push(user.id); return user;
  };
  t.after(async () => {
    await sql`DELETE FROM "SecurityNotifications" WHERE recipient = ANY(${sql.array(addresses, 25)}::text[])`;
    await sql`DELETE FROM "MfaRecoveryRequests" WHERE user_id = ANY(${sql.array(users, 2950)}::uuid[])`;
    await sql`DELETE FROM "Users" WHERE id = ANY(${sql.array(users, 2950)}::uuid[])`;
    await sql`DELETE FROM "Gates" WHERE branch_id IN (SELECT id FROM "Branches" WHERE organization_id = ANY(${sql.array(orgs, 2950)}::uuid[]))`;
    await sql`DELETE FROM "Branches" WHERE organization_id = ANY(${sql.array(orgs, 2950)}::uuid[])`;
    await sql`DELETE FROM "Organizations" WHERE id = ANY(${sql.array(orgs, 2950)}::uuid[])`;
    await sql.end();
  });
  const org1 = await makeOrg("one"), org2 = await makeOrg("two");
  const user = await makeUser("admin", org1, "admin");
  const other = await makeUser("other", org2);
  const sessionId = randomUUID();
  const recovery = "recovery." + tag + "@example.test"; addresses.push(recovery);
  let code;
  const deliverCode = async mail => { code = mail.text.match(/\b\d{6}\b/)[0]; return { success: true }; };
  const send = value => sendRecoveryContactOtp(user.id, { type: "email", value, password, sessionId }, { deliver: deliverCode });
  const verify = (value, otp, sid = sessionId) => verifyRecoveryContactOtp(user.id, { type: "email", value, otp, sessionId: sid });
  assert.equal((await getRecoveryContacts(user.id)).recovery_mandate_pending, true);

  await t.test("reauthentication and session binding protect email replacement", async () => {
    await assert.rejects(sendRecoveryContactOtp(user.id, { value: recovery, password: "wrong", sessionId }, { deliver: deliverCode }));
    await send(recovery);
    assert.equal((await getRecoveryContacts(user.id)).is_recovery_email_verified, false);
    await assert.rejects(verify(recovery, code, randomUUID()));
    const attempts = await Promise.allSettled([verify(recovery, code), verify(recovery, code)]);
    assert.equal(attempts.filter(x => x.status === "fulfilled").length, 1);
    assert.equal((await getRecoveryContacts(user.id)).recovery_mandate_pending, false);
    await assert.rejects(verify(recovery, code));
  });
  await t.test("expired codes and attempt limits preserve the old verified address", async () => {
    const replacement = "replacement." + tag + "@example.test"; addresses.push(replacement);
    await sql`UPDATE "RecoveryEmailChallenges" SET created_at = now() - interval '40 seconds' WHERE user_id = ${user.id}`;
    await send(replacement);
    for (let i = 0; i < 5; i++) await assert.rejects(verify(replacement, code === "000000" ? "000001" : "000000"));
    await assert.rejects(verify(replacement, code));
    await sql`UPDATE "RecoveryEmailChallenges" SET created_at = now() - interval '40 seconds' WHERE user_id = ${user.id}`;
    await send(replacement);
    await sql`UPDATE "RecoveryEmailChallenges" SET expires_at = now() - interval '1 second' WHERE user_id = ${user.id}`;
    await assert.rejects(verify(replacement, code));
    assert.equal((await getRecoveryContacts(user.id)).recovery_email, recovery);
  });
  await t.test("replacement alerts the previous verified address after confirmation", async () => {
    const first = "old." + tag + "@example.test", next = "new." + tag + "@example.test";
    addresses.push(first, next);
    const sendOther = value => sendRecoveryContactOtp(other.id, { value, password, sessionId }, { deliver: deliverCode });
    await sendOther(first);
    await verifyRecoveryContactOtp(other.id, { value: first, otp: code, sessionId });
    await sql`UPDATE "RecoveryEmailChallenges" SET created_at = now() - interval '40 seconds' WHERE user_id = ${other.id}`;
    await sendOther(next);
    assert.equal((await getRecoveryContacts(other.id)).recovery_email, first);
    await verifyRecoveryContactOtp(other.id, { value: next, otp: code, sessionId });
    const alerts = await sql`SELECT recipient FROM "SecurityNotifications" WHERE event = 'recovery_email_changed'
      AND recipient IN (${first}, ${next})`;
    assert.ok(alerts.some(a => a.recipient === first));
    assert.ok(alerts.some(a => a.recipient === next));
  });
  const captured = [];
  const deliver = async mail => { captured.push(mail); return { success: true }; };
  await t.test("only primary and verified recovery addresses receive reset links", async () => {
    await requestPasswordRecovery("unknown." + tag + "@example.test", { deliver });
    await requestPasswordRecovery("replacement." + tag + "@example.test", { deliver });
    assert.equal(captured.length, 0);
    await requestPasswordRecovery(recovery.toUpperCase(), { deliver });
    assert.equal(captured[0].to, recovery);
    await sql`UPDATE "PasswordRecoveryTokens" SET created_at = now() - interval '40 seconds' WHERE user_id = ${user.id}`;
    await requestPasswordRecovery(user.email, { deliver });
    assert.equal(captured[1].to, user.email);
  });
  await t.test("reset is single use, revokes sessions, preserves MFA and sends alerts", async () => {
    await sql`UPDATE "Users" SET is_2fa_enabled = true, totp_secret = 'TESTONLY' WHERE id = ${user.id}`;
    await sql`INSERT INTO "AuthSessions" (id, user_id, session_version, expires_at)
      VALUES (${sessionId}, ${user.id}, 0, now() + interval '1 day')`;
    const input = { token: captured[0].token, newPassword: "NewPassword123!", confirmPassword: "NewPassword123!" };
    const result = await resetPasswordService(input);
    assert.equal(result.user.id, user.id);
    await assert.rejects(resetPasswordService(input));
    await assert.rejects(resetPasswordService({ ...input, token: captured[1].token }));
    const [updated] = await sql`SELECT * FROM "Users" WHERE id = ${user.id}`;
    assert.equal(updated.is_2fa_enabled, true);
    assert.equal(await bcrypt.compare(input.newPassword, updated.password), true);
    assert.ok(updated.session_version > 0);
    const [session] = await sql`SELECT revoked_at FROM "AuthSessions" WHERE id = ${sessionId}`;
    assert.ok(session.revoked_at);
    const alerts = await sql`SELECT recipient FROM "SecurityNotifications" WHERE event = 'password_reset'
      AND recipient IN (${user.email}, ${recovery})`;
    assert.equal(alerts.length, 2);
  });
  await t.test("expired, cross-organization and suspended-account tokens fail", async () => {
    await requestPasswordRecovery(other.email, { deliver });
    const token = captured.at(-1).token;
    await sql`UPDATE "PasswordRecoveryTokens" SET organization_id = ${org1} WHERE user_id = ${other.id}`;
    const input = { token, newPassword: "NewPassword123!", confirmPassword: "NewPassword123!" };
    await assert.rejects(resetPasswordService(input));
    await sql`UPDATE "PasswordRecoveryTokens" SET organization_id = ${org2}, expires_at = now() - interval '1 second'
      WHERE user_id = ${other.id}`;
    await assert.rejects(resetPasswordService(input));
    await sql`UPDATE "PasswordRecoveryTokens" SET expires_at = now() + interval '1 minute' WHERE user_id = ${other.id}`;
    await sql`UPDATE "Organizations" SET is_active = false WHERE id = ${org2}`;
    await assert.rejects(resetPasswordService(input));
    await sql`UPDATE "Organizations" SET is_active = true WHERE id = ${org2}`;
  });
  await t.test("backup codes are single-use and recovery needs an authorized approver", async () => {
    const secret = authenticator.generateSecret();
    await sql`UPDATE "Users" SET totp_secret = ${secret} WHERE id = ${user.id}`;
    await assert.rejects(sendRecoveryContactOtp(user.id, { value: "blocked@example.test",
      password: "NewPassword123!", authenticatorCode: authenticator.generate(secret) === "000000" ? "000001" : "000000", sessionId }, { deliver: deliverCode }));
    const regenerated = await regenerateBackupCodes(user.id, "NewPassword123!", authenticator.generate(secret));
    assert.equal(regenerated.length, 8);
    await assert.rejects(regenerateBackupCodes(user.id, "NewPassword123!", authenticator.generate(secret)));
    const [current] = await sql`SELECT * FROM "Users" WHERE id = ${user.id}`;
    const codes = await sql.begin(tx => createBackupCodes(tx, user.id));
    const challenge1 = await issueTotpLoginChallenge(current);
    const challenge2 = await issueTotpLoginChallenge(current);
    const attempts = await Promise.allSettled([loginWithBackupCode(challenge1, codes[0]), loginWithBackupCode(challenge2, codes[0])]);
    assert.equal(attempts.filter(x => x.status === "fulfilled").length, 1);
    await assert.rejects(regenerateBackupCodes(user.id, "wrong", "000000"));
    const challenge3 = await issueTotpLoginChallenge(current);
    await requestMfaRecovery(challenge3);
    const [request] = await sql`SELECT id FROM "MfaRecoveryRequests" WHERE user_id = ${user.id} AND status = 'pending'`;
    assert.ok(request);
    await assert.rejects(approveMfaRecovery(other.id, request.id, { password, otp: "000000", identityVerified: true, reference: "CASE-123" }));
    const admin = await makeUser("platform", null, "super_admin");
    const adminSecret = authenticator.generateSecret();
    await sql`UPDATE "Users" SET is_2fa_enabled = true, totp_secret = ${adminSecret} WHERE id = ${admin.id}`;
    await assert.rejects(approveMfaRecovery(admin.id, request.id, { password, otp: authenticator.generate(adminSecret), identityVerified: false, reference: "CASE-123" }));
    await approveMfaRecovery(admin.id, request.id, { password, otp: authenticator.generate(adminSecret), identityVerified: true, reference: "CASE-123" });
    const [reset] = await sql`SELECT * FROM "Users" WHERE id = ${user.id}`;
    assert.equal(reset.is_2fa_enabled, false);
    assert.equal(reset.mfa_enrollment_required, true);
    assert.equal((await getMeService(user.id))[0].mfa_enrollment_required, true);
    await assert.rejects(approveMfaRecovery(admin.id, request.id, { password, otp: authenticator.generate(adminSecret), identityVerified: true, reference: "CASE-123" }));
    await assert.rejects(loginWithBackupCode(challenge3, codes[1]));
  });
});
