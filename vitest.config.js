import { defineConfig } from "vitest/config";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    globals: true,
    setupFiles: ["tests/setup.js"],
    include: ["tests/**/*.test.js"],
    hookTimeout: 60000,
    testTimeout: 30000,
    fileParallelism: false,
  },
});
