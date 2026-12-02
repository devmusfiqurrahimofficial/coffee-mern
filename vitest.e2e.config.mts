import { fileURLToPath } from "url";
import { defineConfig } from "vitest/config";

// End-to-end checks against a running server (see tests/e2e/*.e2e.test.ts).
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { environment: "node", include: ["tests/e2e/**/*.e2e.test.ts"], testTimeout: 30_000, fileParallelism: false },
});
