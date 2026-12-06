#!/usr/bin/env node
/**
 * Build the browser driver the page model starts in its worker.
 *
 * The driver is a real Node entry (it talks to Playwright over a message port),
 * so it cannot live inside a bundled section: it is compiled to
 * `dist/browser-driver.js` and the stand starts THAT file, never the source.
 */
import { spawnSync } from "node:child_process";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const bin = path.join(root, "node_modules", ".bin", "esbuild");
const entry = path.join(root, "default", "report", "page-model", "browser-driver.ts");
const outfile = path.join(root, "dist", "browser-driver.js");

const run = spawnSync(
	bin,
	[entry, "--bundle", "--platform=node", "--format=esm", "--target=node22", "--external:playwright", `--outfile=${outfile}`],
	{ cwd: root, stdio: "inherit" },
);
if (run.status !== 0) process.exit(run.status ?? 1);
