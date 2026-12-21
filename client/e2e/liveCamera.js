// Supply a synthetic live stream to browser journeys without using a device camera.
import assert from "node:assert/strict";

export async function installTestCamera(page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 480;
        const context = canvas.getContext("2d");
        const draw = () => {
          context.fillStyle = "#447799";
          context.fillRect(0, 0, canvas.width, canvas.height);
        };
        draw();
        const stream = canvas.captureStream(15);
        const timer = setInterval(() => {
          if (stream.getVideoTracks()[0]?.readyState === "ended") {
            clearInterval(timer);
            return;
          }
          draw();
        }, 100);
        return stream;
      },
    });
  });
  // Exercise the live capture fallback when face guidance is unavailable.
  await page.route("**/mediapipe/blaze_face_short_range.tflite", (route) => route.abort());
}

export async function captureTestPhoto(page) {
  const frame = page.getByTestId("camera-preview-frame");
  await frame.locator("video").waitFor();
  await page.waitForFunction(() => {
    const video = document.querySelector('[data-testid="camera-preview-frame"] video');
    return video && video.readyState >= 2 && video.videoWidth > 0;
  });
  const preview = await frame.evaluate(element => {
    const video = element.querySelector("video");
    const bounds = element.getBoundingClientRect();
    const videoBounds = video.getBoundingClientRect();
    return {
      width: bounds.width, height: bounds.height,
      videoWidth: videoBounds.width, videoHeight: videoBounds.height,
      fit: getComputedStyle(video).objectFit,
    };
  });
  assert.ok(Math.abs(preview.width / preview.height - 3 / 4) < 0.01, "Camera frame should be portrait");
  assert.ok(Math.abs(preview.width - preview.videoWidth) < 1 && Math.abs(preview.height - preview.videoHeight) < 1,
    "Live video should fill the camera frame");
  assert.equal(preview.fit, "cover");
  const capture = page.getByRole("button", { name: "Capture", exact: true });
  await capture.click();
  const photo = page.getByAltText("Captured", { exact: true });
  await photo.waitFor();
  const size = await photo.evaluate(async image => {
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  });
  assert.ok(Math.abs(size.width / size.height - 3 / 4) < 0.01, "Saved photo should match the preview crop");
  await page.getByRole("button", { name: "Use this photo" }).click();
}
