/** Tests run in plain Node. "@/..." means the repo root, the same as in the app. */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)).replace(/\/$/, "") } },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
