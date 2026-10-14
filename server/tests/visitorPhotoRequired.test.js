import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import sourceFs from "node:fs/promises";

let uploadRoot;
let previousUploadRoot;
let server;
let baseUrl;
let uploadMiddleware;
let validateSignature;
let requirePhoto;
let checkInService;
let database;

before(async () => {
  previousUploadRoot = process.env.UPLOAD_BASE_DIR;
  uploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), "visitmi-photo-test-"));
  process.env.UPLOAD_BASE_DIR = uploadRoot;
  process.env.NODE_ENV = "test";
  process.env.POSTGRES_HOST = "127.0.0.1";
  process.env.POSTGRES_PORT = "5432";
  process.env.POSTGRES_DB = "visitmi_photo_guard_test";
  process.env.POSTGRES_USER = "synthetic";
  process.env.POSTGRES_PASSWORD = "synthetic";
  ({ uploadVisitorPhoto: uploadMiddleware, validateVisitorPhotoSignature: validateSignature, requireVisitorPhoto: requirePhoto } =
    await import("../middlewares/upload.middleware.js"));
  ({ checkInService } = await import("../services/visitorService.js"));
  database = (await import("../db/database.js")).default;
  const app = express();
  app.post("/api/v1/visitor/check-in/:slug", uploadMiddleware, validateSignature, requirePhoto,
    (_req, res) => res.status(201).json({ success: true }));
  app.use((error, _req, res, _next) => res.status(error.statusCode || 500).json({ message: error.message }));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (database) await database.end({ timeout: 1 });
  if (uploadRoot) await fs.rm(uploadRoot, { recursive: true, force: true });
  if (previousUploadRoot === undefined) delete process.env.UPLOAD_BASE_DIR;
  else process.env.UPLOAD_BASE_DIR = previousUploadRoot;
});

test("direct check-in API request without a photo receives 400 before the route handler", async () => {
  const response = await fetch(`${baseUrl}/api/v1/visitor/check-in/example-org`, { method: "POST" });
  assert.equal(response.status, 400);
  assert.match((await response.json()).message, /visitor photo is required/i);
});

test("check-in service rejects missing photo before any database work", async () => {
  await assert.rejects(checkInService({
    first_name: "Synthetic", last_name: "Visitor", email: "visitor@example.invalid",
  }, null, "127.0.0.1", { organization_id: "synthetic-org" }), {
    statusCode: 400,
    message: /valid visitor photo/i,
  });
});

test("check-in photo upload rejects unsupported types and files over 5 MB", async () => {
  const unsupported = new FormData();
  unsupported.append("visitor_photo", new Blob(["not an image"], { type: "text/plain" }), "note.txt");
  const typeResponse = await fetch(`${baseUrl}/api/v1/visitor/check-in/example-org`, { method: "POST", body: unsupported });
  assert.equal(typeResponse.status, 400);

  const invalidSignature = new FormData();
  invalidSignature.append("visitor_photo", new Blob(["not a jpeg"], { type: "image/jpeg" }), "fake.jpg");
  const signatureResponse = await fetch(`${baseUrl}/api/v1/visitor/check-in/example-org`, { method: "POST", body: invalidSignature });
  assert.equal(signatureResponse.status, 400);

  const oversized = new FormData();
  oversized.append("visitor_photo", new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/jpeg" }), "large.jpg");
  const sizeResponse = await fetch(`${baseUrl}/api/v1/visitor/check-in/example-org`, { method: "POST", body: oversized });
  assert.equal(sizeResponse.status, 413);
  assert.equal((await fs.readdir(path.join(uploadRoot, "visitor_photos"))).length, 0,
    "rejected uploads must not leave partial photo files");
});

test("the actual visitor route requires the photo before validation and controller execution", async () => {
  const routeSource = await sourceFs.readFile(new URL("../routers/visitorRoutes.js", import.meta.url), "utf8");
  const route = routeSource.match(/router\.post\(\s*"\/check-in\/:slug"([\s\S]*?)\n\s*\)/)?.[1] ?? "";
  assert.match(route, /uploadVisitorPhoto[\s\S]*validateVisitorPhotoSignature[\s\S]*requireVisitorPhoto[\s\S]*checkInValidations[\s\S]*checkIn/);
});
