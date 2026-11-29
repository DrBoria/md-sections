// The shared configs come from the published `@md-code/config` package (a standalone
// repository has no `../eslint` to require by path).
const { next: reactConfig, products: productsConfig } = require("@md-code/config/eslint");
const path = require("node:path");
  // The scan scope of the repository this package lives in comes from the ONE place
  // it is stated — the root `eslint.config.cjs` — so `eslint .` here skips exactly
  // what a repo-wide run skips. Never a copy.
  const repositoryConfig = require(path.resolve(__dirname, "..", "..", "eslint.config.cjs"));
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
  // The uniqueness rules anchor their root on the nearest `.git` above the linted
  // file — and this package is a repository of its own, so that would be THIS
  // folder, not the monorepo whose `.turbo/md-code/file-index.jsonl` they read. The
  // monorepo root is therefore stated here, in the package's ESLint config: two
  // levels above this file.
  // The repository scope, from the root config.
  { ignores: repositoryConfig.ignores },
  ...productsConfig.configure({ root: path.resolve(__dirname, "..", "..") }),
];
