import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["test/**/*.test.ts"],
    setupFiles: ["./test/setup.ts"],
  },
  resolve: {
    // In tests we resolve the workspace dependency to source (its dist/ is not built yet).
    alias: {
      "@lattice/core": fileURLToPath(new URL("../core/src/index.ts", import.meta.url)),
    },
  },
});
