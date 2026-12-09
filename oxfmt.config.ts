import { defineConfig } from "oxfmt";

export default defineConfig({
  ignorePatterns: ["/.archive/", "/.archive/**"],
  overrides: [
    {
      excludeFiles: ["**/*.json", "**/*.jsonc"],
      files: [
        "**/*.cjs",
        "**/*.cts",
        "**/*.js",
        "**/*.jsx",
        "**/*.mjs",
        "**/*.mts",
        "**/*.ts",
        "**/*.tsx",
      ],
      options: {
        trailingComma: "all",
      },
    },
  ],
  printWidth: 80,
  sortImports: {
    groups: [
      "type-builtin",
      "value-builtin",
      "type-external",
      "value-external",
      ["type-internal", "type-subpath"],
      ["value-internal", "value-subpath"],
      ["type-parent", "type-sibling", "type-index"],
      ["value-parent", "value-sibling", "value-index"],
      "style",
      "unknown",
    ],
    internalPattern: ["#/"],
    newlinesBetween: false,
  },
  sortPackageJson: {
    sortScripts: true,
  },
  sortTailwindcss: {
    stylesheet: "./src/app/globals.css",
  },
  tabWidth: 2,
  trailingComma: "none",
});
