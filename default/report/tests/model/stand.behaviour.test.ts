// The page-behaviour contract against the REAL pages of the three tools in a
// real browser. The facts each suite reads are DERIVED from the report and the
// page of the same run (`factsOf`), never typed here.
//
// The page is opened once per tool before the suites are declared, because a
// fact must be known when a case is named. A report that states a group while
// the page draws none — or the reverse — is the defect these suites exist for:
// the tool whose facts cannot be derived fails with that sentence.

import { afterAll, describe, it } from "vitest";

import type { ToolName } from "@md-code/sections/default/report/page-model/types";

import { factsOf, runBehaviour } from "./behaviour";
import { assertSameRun, openStand, readEslintReport } from "./stand";
import type { Stand } from "./stand";

const TOOLS: readonly ToolName[] = ["entities-uniqueness", "utils-uniqueness", "component-uniqueness"];
const REPORT = readEslintReport();

const stands = new Map<ToolName, Stand>();
for (const tool of TOOLS) stands.set(tool, await openStand(tool));

afterAll(async () => {
	for (const stand of stands.values()) await stand.close();
});

describe.each(TOOLS)("%s", (tool) => {
	const stand = stands.get(tool);
	if (stand === undefined) throw new Error(`the ${tool} page did not open`);
	const make = () => {
		stand.reset();

		return stand.model;
	};

	assertSameRun(tool, REPORT, make());
	const outcome = factsOf(tool, REPORT, make());

	if ("facts" in outcome) {
		runBehaviour(outcome.facts, make);
	} else {
		it("states one group of duplicates on both sides", () => {
			throw new Error(
				`${outcome.missing} — the rule must print ONE \`groupOfDuplicates\` message for a group, and the page must draw ONE row for it`,
			);
		});
	}
});
