import { defineConfig } from "oxlint";

export default defineConfig({
  env: {
    browser: true,
    es2026: true,
    node: true,
  },
  ignorePatterns: ["/.archive/", "/.archive/**"],
  jsPlugins: [
    "eslint-plugin-better-tailwindcss",
    "eslint-plugin-perfectionist",
    "oxlint-tailwindcss",
  ],
  options: {
    typeAware: true,
    typeCheck: true,
  },
  plugins: ["oxc", "typescript", "unicorn", "import"],
  rules: {
    "better-tailwindcss/enforce-canonical-classes": "warn",
    "import/consistent-type-specifier-style": ["warn", "prefer-top-level"],
    "no-restricted-imports": [
      "warn",
      {
        paths: [
          {
            allowImportNames: ["default"],
            allowTypeImports: true,
            message: 'Always use `import React from "react"`.',
            name: "react",
          },
        ],
      },
    ],
    "perfectionist/sort-array-includes": "warn",
    "perfectionist/sort-arrays": "warn",
    "perfectionist/sort-classes": "warn",
    "perfectionist/sort-decorators": "warn",
    "perfectionist/sort-enums": "warn",
    "perfectionist/sort-export-attributes": "warn",
    "perfectionist/sort-exports": "warn",
    "perfectionist/sort-heritage-clauses": "warn",
    "perfectionist/sort-import-attributes": "warn",
    "perfectionist/sort-interfaces": "warn",
    "perfectionist/sort-intersection-types": "warn",
    "perfectionist/sort-jsx-props": "warn",
    "perfectionist/sort-maps": "warn",
    "perfectionist/sort-named-exports": "warn",
    "perfectionist/sort-named-imports": "warn",
    "perfectionist/sort-object-types": "warn",
    "perfectionist/sort-objects": "warn",
    "perfectionist/sort-sets": "warn",
    "perfectionist/sort-switch-case": "warn",
    "perfectionist/sort-union-types": "warn",
    "perfectionist/sort-variable-declarations": "warn",
    "sort-keys": "warn",
    "tailwindcss/enforce-canonical": "warn",
    "tailwindcss/enforce-logical": "warn",
    "tailwindcss/prefer-scale-token": "warn",
    "tailwindcss/prefer-theme-tokens": "warn",
  },
  settings: {
    "better-tailwindcss": {
      entryPoint: "./src/app/globals.css",
      rootFontSize: 16,
    },
    tailwindcss: {
      entryPoint: "./src/app/globals.css",
    },
  },
});
