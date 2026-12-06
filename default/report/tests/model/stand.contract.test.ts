// One suite per tool over the REAL baseline page: the ESLint CLI model against
// the page in a real browser. One browser per tool, one page per tool, and
// every test starts again from the findings list.

import { afterAll, beforeAll, describe } from "vitest";

import { createCliModel } from "@md-code/sections/default/report/page-model/cli-model";
import type { ToolName } from "@md-code/sections/default/report/page-model/types";

import { runCliContract } from "./contract";
import { assertSameRun, openStand, readEslintReport } from "./stand";
import type { Stand } from "./stand";

const TOOLS: readonly ToolName[] = ["entities-uniqueness", "utils-uniqueness", "component-uniqueness"];
const REPORT = readEslintReport();

describe.each(TOOLS)("%s on its real page", (tool) => {
	let stand: Stand | undefined;

	beforeAll(async () => {
		stand = await openStand(tool);
		assertSameRun(tool, REPORT, stand.model);
	}, 300_000);

	afterAll(async () => {
		await stand?.close();
	});

	runCliContract(
		`${tool}: cli ↔ browser`,
		() => createCliModel(REPORT, tool),
		() => {
			if (stand === undefined) throw new Error(`the ${tool} page did not open`);
			stand.reset();

			return stand.model;
		},
	);
});
