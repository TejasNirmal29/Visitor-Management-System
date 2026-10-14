import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import ApiError from "./ApiError.js";

export const getCheckInRequestIdentity = async (req, target) => {
  const key = String(req.get("Idempotency-Key") ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) {
    throw new ApiError(400, "A valid Idempotency-Key UUID header is required");
  }
  if (!req.file?.path) throw new ApiError(400, "A visitor photo is required to check in");
  const requestBody = { ...req.body };
  delete requestBody.visitor_otp;
  delete requestBody.otp;
  delete requestBody.email;
  delete requestBody.phone;
  const photoHash = createHash("sha256").update(await fs.readFile(req.file.path)).digest("hex");
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ target, body: requestBody, photoHash }))
    .digest("hex");
  return { key, fingerprint };
};
