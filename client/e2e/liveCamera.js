// Supply a synthetic live stream to browser journeys without using a device camera.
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
  await page.route("**/models/tiny_face_detector_model*", (route) => route.abort());
}

export async function captureTestPhoto(page) {
  const capture = page.getByRole("button", { name: "Capture", exact: true });
  await capture.click();
  await page.getByRole("button", { name: "Use this photo" }).click();
}
