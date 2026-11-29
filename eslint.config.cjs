// The shared configs come from the published `@md/eslint` package (a standalone
// repository has no `../eslint` to require by path).
const reactConfig = require("@md/eslint/next");
const productsConfig = require("@md/eslint/products");
// The three uniqueness products run here too: they are what the editor shows, and
// they are cheap per package — each builds its catalogue once per process and
// writes it to a package-private path. The architecture rule is NOT wired here:
// it builds one ts-morph state per process over the whole repository, so it is
// run once by `follow-architecture` itself.

module.exports = [
  ...reactConfig,
  {
    // Both build/test configs are outside the typed lint project
    // (`tsconfig.json` excludes them), so they must not be fed to the
    // type-aware parser.
    ignores: [
      "vite.config.ts",
      "vitest.config.ts",
      "dist/**",
      "build/**",
      "coverage/**",
      "node_modules/**",
      "reports/**",
    ],
  },
  ...productsConfig,
];
