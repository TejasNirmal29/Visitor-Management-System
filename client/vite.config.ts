import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { fileURLToPath } from "url";

// https://vite.dev/config/
const currentDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
