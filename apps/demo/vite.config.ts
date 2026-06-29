import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// GitHub Pages serves project sites under /<repo>/; set VITE_BASE in the deploy workflow.
const base = process.env["VITE_BASE"] ?? "/";

export default defineConfig({
  base,
  plugins: [react()],
  resolve: {
    dedupe: ["react", "react-dom"],
    // Dev + build resolve the workspace packages to source for instant HMR (no pre-build step).
    alias: {
      "@lattice/core": fileURLToPath(new URL("../../packages/core/src/index.ts", import.meta.url)),
      "@lattice/grid": fileURLToPath(new URL("../../packages/grid/src/index.ts", import.meta.url)),
    },
  },
  server: { port: 5173, host: true },
});
