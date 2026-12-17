import test from "node:test";
import assert from "node:assert/strict";
import { CAMERA_PREVIEW_ASPECT_RATIO, cameraCoverCrop } from "../src/components/visitor/cameraCover.ts";

test("landscape iPhone streams crop horizontally to fill the portrait preview", () => {
  assert.deepEqual(cameraCoverCrop(1920, 1080), { x: 555, y: 0, width: 810, height: 1080 });
});

test("portrait streams crop vertically or retain an already matching frame", () => {
  assert.deepEqual(cameraCoverCrop(1080, 1920), { x: 0, y: 240, width: 1080, height: 1440 });
  assert.deepEqual(cameraCoverCrop(720, 960), { x: 0, y: 0, width: 720, height: 960 });
  for (const [width, height] of [[640, 480], [1080, 1920], [480, 640]]) {
    const crop = cameraCoverCrop(width, height);
    assert.equal(crop.width / crop.height, CAMERA_PREVIEW_ASPECT_RATIO);
    assert.ok(crop.x >= 0 && crop.y >= 0);
    assert.ok(crop.x + crop.width <= width && crop.y + crop.height <= height);
  }
});

test("unavailable camera dimensions are rejected", () => {
  for (const dimensions of [[0, 480], [640, 0], [-1, 480], [NaN, 480]]) {
    assert.throws(() => cameraCoverCrop(...dimensions), RangeError);
  }
});
