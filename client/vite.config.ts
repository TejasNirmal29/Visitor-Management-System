import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { fileURLToPath } from "url";
import { createReadStream, readFileSync } from "node:fs";

// https://vite.dev/config/
const currentDir = path.dirname(fileURLToPath(import.meta.url));

// Serve the matching MediaPipe runtime locally in development and production.
function mediaPipeRuntime(): Plugin {
  const directory = path.resolve(currentDir, "node_modules/@mediapipe/tasks-vision/wasm");
  const files = ["vision_wasm_internal.js", "vision_wasm_internal.wasm"];
  return {
    name: "mediapipe-runtime",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const file = request.url?.split("?")[0].split("/").pop();
        if (!file || !files.includes(file) || request.url?.split("?")[0] !== `/mediapipe/wasm/${file}`) {
          next();
          return;
        }
        response.setHeader("Content-Type", file.endsWith(".wasm") ? "application/wasm" : "text/javascript");
        createReadStream(path.join(directory, file)).on("error", next).pipe(response);
      });
    },
    generateBundle() {
      for (const file of files) {
        this.emitFile({ type: "asset", fileName: `mediapipe/wasm/${file}`, source: readFileSync(path.join(directory, file)) });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), mediaPipeRuntime()],
  resolve: {
    alias: {
      "@": path.resolve(currentDir, "./src"),
    },
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) {
            return undefined;
          }

          const parts = id.split(/node_modules[\\/]/).slice(1);
          if (!parts.length) {
            return undefined;
          }

          const pkgPath = parts[0];
          const packageName = pkgPath.startsWith("@")
            ? parts.slice(0, 2).join("/")
            : pkgPath;
          return `vendor-${packageName.replace("@", "").replace("/", "-")}`;
        },
      },
    },
  },
});
