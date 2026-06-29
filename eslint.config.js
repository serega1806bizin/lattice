import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/build/**",
      "**/coverage/**",
      "**/node_modules/**",
      "**/.tsbuild/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
    },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
    },
  },

  // --- Architectural invariant: @lattice/core stays DOM-free and depends on nothing above it.
  //     (DOM-free is also enforced at compile time: core tsconfig omits the "DOM" lib.)
  {
    files: ["packages/core/**/*.ts"],
    languageOptions: { globals: {} },
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "window", message: "core must stay DOM-free (DECISIONS.md D3)." },
        { name: "document", message: "core must stay DOM-free (DECISIONS.md D3)." },
        { name: "navigator", message: "core must stay DOM-free (DECISIONS.md D3)." },
        { name: "localStorage", message: "core must stay DOM-free (DECISIONS.md D3)." },
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@lattice/grid", "@lattice/grid/*", "@lattice/worker", "@lattice/worker/*"],
              message: "core must not depend on grid/worker (layering, DECISIONS.md D3).",
            },
          ],
        },
      ],
    },
  },

  // --- Browser globals for grid + demo.
  {
    files: ["packages/grid/**/*.{ts,tsx}", "apps/demo/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser } },
  },

  // --- Node globals for bench + config files.
  {
    files: ["bench/**/*.ts", "**/*.config.{ts,js}"],
    languageOptions: { globals: { ...globals.node } },
  },

  eslintConfigPrettier,
);
