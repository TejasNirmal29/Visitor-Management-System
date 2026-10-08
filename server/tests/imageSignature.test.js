import test from "node:test";
import assert from "node:assert/strict";
import { hasValidImageSignature } from "../utils/imageSignature.js";

test("accepts supported image signatures and rejects a MIME/signature mismatch", () => {
  assert.equal(hasValidImageSignature(Buffer.from([0xff, 0xd8, 0xff, 0x00]), "image/jpeg"), true);
  assert.equal(hasValidImageSignature(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), "image/png"), true);
  const webp = Buffer.alloc(12);
  webp.write("RIFF", 0, "ascii");
  webp.write("WEBP", 8, "ascii");
  assert.equal(hasValidImageSignature(webp, "image/webp"), true);
  assert.equal(hasValidImageSignature(Buffer.from("not-an-image"), "image/jpeg"), false);
  assert.equal(hasValidImageSignature(Buffer.from("GIF89a"), "image/gif"), false);
});
