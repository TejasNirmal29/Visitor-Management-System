import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

let uploadRoot;
let previousUploadRoot;
let loadVisitorPhotoAttachment;
let sendCheckInApprovalNotification;
let database;

before(async () => {
  previousUploadRoot = process.env.UPLOAD_BASE_DIR;
  uploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), "visitmi-email-photo-test-"));
  process.env.UPLOAD_BASE_DIR = uploadRoot;
  process.env.NODE_ENV = "test";

  await fs.mkdir(path.join(uploadRoot, "visitor_photos"), { recursive: true });

  ({
    loadVisitorPhotoAttachment,
    sendCheckInApprovalNotification,
  } = await import("../services/visitorService.js"));
  database = (await import("../db/database.js")).default;
});

after(async () => {
  if (database) await database.end({ timeout: 1 }).catch(() => {});
  if (uploadRoot) await fs.rm(uploadRoot, { recursive: true, force: true });
  if (previousUploadRoot === undefined) delete process.env.UPLOAD_BASE_DIR;
  else process.env.UPLOAD_BASE_DIR = previousUploadRoot;
});

test("loadVisitorPhotoAttachment returns null for empty or invalid paths", async () => {
  assert.equal(await loadVisitorPhotoAttachment(null), null);
  assert.equal(await loadVisitorPhotoAttachment(""), null);
  assert.equal(await loadVisitorPhotoAttachment("   "), null);
  assert.equal(await loadVisitorPhotoAttachment("invalid-file.exe"), null);
  assert.equal(await loadVisitorPhotoAttachment("../../../etc/shadow"), null);
  assert.equal(await loadVisitorPhotoAttachment("nonexistent.jpg"), null);
});

test("loadVisitorPhotoAttachment successfully loads JPEG and returns CID attachment", async () => {
  const testFileName = "test-visitor-1234.jpg";
  const testFilePath = path.join(uploadRoot, "visitor_photos", testFileName);
  const dummyJpgBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  await fs.writeFile(testFilePath, dummyJpgBytes);

  const attachment = await loadVisitorPhotoAttachment(`/uploads/visitor_photos/${testFileName}`);
  assert.ok(attachment, "Attachment should be loaded");
  assert.equal(attachment.filename, testFileName);
  assert.equal(attachment.cid, "visitor-photo");
  assert.equal(attachment.contentType, "image/jpeg");
  assert.deepEqual(attachment.content, dummyJpgBytes);
});

test("loadVisitorPhotoAttachment successfully loads PNG and WebP attachments", async () => {
  const pngFileName = "visitor-photo-5678.png";
  const pngFilePath = path.join(uploadRoot, "visitor_photos", pngFileName);
  const dummyPngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  await fs.writeFile(pngFilePath, dummyPngBytes);

  const pngAttachment = await loadVisitorPhotoAttachment(`/uploads/visitor_photos/${pngFileName}`);
  assert.ok(pngAttachment);
  assert.equal(pngAttachment.contentType, "image/png");
  assert.equal(pngAttachment.cid, "visitor-photo");

  const webpFileName = "visitor-photo-9012.webp";
  const webpFilePath = path.join(uploadRoot, "visitor_photos", webpFileName);
  const dummyWebpBytes = Buffer.from("RIFF....WEBPVP8 ");
  await fs.writeFile(webpFilePath, dummyWebpBytes);

  const webpAttachment = await loadVisitorPhotoAttachment(webpFileName);
  assert.ok(webpAttachment);
  assert.equal(webpAttachment.contentType, "image/webp");
  assert.equal(webpAttachment.cid, "visitor-photo");
});

test("sendCheckInApprovalNotification includes inline CID image and attachment when photo exists", async () => {
  const testFileName = "checkin-test-photo.jpg";
  const testFilePath = path.join(uploadRoot, "visitor_photos", testFileName);
  const dummyJpgBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  await fs.writeFile(testFilePath, dummyJpgBytes);

  let capturedEmailPayload = null;
  const mockSendApproval = async (payload) => {
    capturedEmailPayload = payload;
    return { success: true };
  };

  const dummyCreated = {
    appointment: [{ id: "11111111-1111-4111-8111-111111111111", visitor_img: `/uploads/visitor_photos/${testFileName}`, branch_id: null }],
    employee: { first_name: "HostFirst", last_name: "HostLast", email: "host@example.com" },
  };

  const dummyInput = {
    first_name: "VisitorFirst",
    last_name: "VisitorLast",
    email: "visitor@example.com",
    phone: "9876543210",
    company: "Acme Corp",
    employee_id: "host-uuid",
  };

  const dummyOrgPlan = {
    organization_id: "22222222-2222-4222-8222-222222222222",
    features: { email_notifications: true },
  };

  const originalBegin = database.begin;
  database.begin = async () => ({
    approveToken: "dummy-approve-token-43chars-padded-000000000",
    rejectToken: "dummy-reject-token-43chars-padded-000000000",
  });

  try {
    const result = await sendCheckInApprovalNotification({
      created: dummyCreated,
      input: dummyInput,
      org_plan: dummyOrgPlan,
      sendApprovalNotification: mockSendApproval,
    });

    assert.equal(result.success, true);
    assert.ok(capturedEmailPayload, "sendApprovalNotification should have been invoked");
    assert.ok(capturedEmailPayload.html.includes('src="cid:visitor-photo"'), "HTML must include inline CID image");
    assert.equal(capturedEmailPayload.attachments?.length, 1);
    assert.equal(capturedEmailPayload.attachments[0].cid, "visitor-photo");
    assert.equal(capturedEmailPayload.attachments[0].filename, testFileName);
    assert.deepEqual(capturedEmailPayload.attachments[0].content, dummyJpgBytes);
  } finally {
    database.begin = originalBegin;
  }
});

test("sendCheckInApprovalNotification omits image and attachment when visitor has no photo", async () => {
  let capturedEmailPayload = null;
  const mockSendApproval = async (payload) => {
    capturedEmailPayload = payload;
    return { success: true };
  };

  const dummyCreated = {
    appointment: [{ id: "11111111-1111-4111-8111-111111111111", visitor_img: null, branch_id: null }],
    employee: { first_name: "HostFirst", last_name: "HostLast", email: "host@example.com" },
  };

  const dummyInput = {
    first_name: "VisitorFirst",
    last_name: "VisitorLast",
    email: "visitor@example.com",
    phone: "9876543210",
    company: "Acme Corp",
    employee_id: "host-uuid",
  };

  const dummyOrgPlan = {
    organization_id: "22222222-2222-4222-8222-222222222222",
    features: { email_notifications: true },
  };

  const originalBegin = database.begin;
  database.begin = async () => ({
    approveToken: "dummy-approve-token-43chars-padded-000000000",
    rejectToken: "dummy-reject-token-43chars-padded-000000000",
  });

  try {
    const result = await sendCheckInApprovalNotification({
      created: dummyCreated,
      input: dummyInput,
      org_plan: dummyOrgPlan,
      sendApprovalNotification: mockSendApproval,
    });

    assert.equal(result.success, true);
    assert.ok(capturedEmailPayload, "sendApprovalNotification should have been invoked");
    assert.equal(capturedEmailPayload.html.includes('src="cid:visitor-photo"'), false);
    assert.equal(capturedEmailPayload.attachments, undefined);
  } finally {
    database.begin = originalBegin;
  }
});
