import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { describe, expect, it } from "vitest";

import { parseGroupMessage, parseMessage } from "@md-code/sections/default/report/page-model/cli-message";
import { createCliModel, ruleIdOf } from "@md-code/sections/default/report/page-model/cli-model";
import type { EslintFile, EslintMessage, ToolName } from "@md-code/sections/default/report/page-model/types";

// The model over the REAL report of the stand run. The report is read where it
// lives — it is never copied into the package.

const STAND_REPORTS = join("apps", "Jabberwock", "reports");
// The JSON the one `eslint .` wrote beside the pages it rendered.
const REPORT = join(STAND_REPORTS, "eslint.json");

/** The report path, found upwards from the working directory. */
const reportPath = (): string => {
	let dir = process.cwd();
	while (!existsSync(join(dir, STAND_REPORTS))) {
		const parent = dirname(dir);
		if (parent === dir) throw new Error(`no ${STAND_REPORTS} above ${process.cwd()}`);
		dir = parent;
	}

	return join(dir, REPORT);
};

const REPORT_FILES: readonly EslintFile[] = JSON.parse(readFileSync(reportPath(), "utf8")) as readonly EslintFile[];

const TOOLS: readonly ToolName[] = ["entities-uniqueness", "utils-uniqueness", "component-uniqueness"];

/** The raw messages of one tool, in report order. */
const messagesOf = (tool: ToolName): readonly EslintMessage[] =>
	REPORT_FILES.flatMap((file) => file.messages.filter((message) => message.ruleId === ruleIdOf(tool)));

/** The kind counts of one tool's findings. */
const kindCounts = (tool: ToolName): Record<string, number> => {
	const counts: Record<string, number> = {};
	for (const row of createCliModel(REPORT_FILES, tool).getFindingsList()) {
		counts[row.kind] = (counts[row.kind] ?? 0) + 1;
	}

	return counts;
};

/** The kind counts the report itself states, message by message. */
const reportedKindCounts = (tool: ToolName): Record<string, number> => {
	const counts: Record<string, number> = {};
	for (const message of messagesOf(tool)) {
		const kind = message.messageId ?? parseMessage(message.message)?.kind ?? parseGroupMessage(message.message)?.kind;
		if (kind === undefined) continue;
		counts[kind] = (counts[kind] ?? 0) + 1;
	}

	return counts;
};

const SCORE_IN_TEXT = /— score ([0-9]+(?:\.[0-9]+)?)/u;

describe("createCliModel over the real report", () => {
	it("lists exactly the messages of its own rule", () => {
		for (const tool of TOOLS) {
			expect(createCliModel(REPORT_FILES, tool).getFindingsList()).toHaveLength(messagesOf(tool).length);
		}
	});

	it("gives every finding the kind its message states", () => {
		for (const tool of TOOLS) {
			expect(kindCounts(tool), tool).toEqual(reportedKindCounts(tool));
		}
	});

	it("leaves no message of the three tools unparsed", () => {
		for (const tool of TOOLS) {
			for (const message of messagesOf(tool)) {
				const parsed = parseMessage(message.message) ?? parseGroupMessage(message.message);
				expect(parsed, message.message).not.toBeNull();
			}
		}
	});

	it("keeps the score every message prints, for every finding", () => {
		for (const tool of TOOLS) {
			const messages = messagesOf(tool);
			const rows = createCliModel(REPORT_FILES, tool).getFindingsList();
			expect(rows).toHaveLength(messages.length);

			for (const [at, row] of rows.entries()) {
				const printed = SCORE_IN_TEXT.exec(messages[at]?.message ?? "");
				expect(printed, row.left.name).not.toBeNull();
				expect(row.score, `score of \`${row.left.name}\``).toBe(Number(printed?.[1]));
			}
		}
	});

	it("keeps the entities categories in the message's order", () => {
		const model = createCliModel(REPORT_FILES, "entities-uniqueness");
		const first = model.getFindingsList()[0];
		expect(first).toBeDefined();
		model.openFinding(first?.id ?? "");

		expect(model.getScoreBreakdown().map((part) => part.id)).toEqual([
			"properties",
			"methods",
			"signature",
			"values",
			"inheritance",
		]);
	});

	it("reads a component message into its parts", () => {
		// The stand run of today lists no component message, so the sentence the
		// rule prints is driven through a report that states one.
		const report: readonly EslintFile[] = [
			{
				filePath: "/stand/apps/Jabberwock/apps/web-evals/src/components/ui/input.tsx",
				messages: [
					{
						ruleId: ruleIdOf("component-uniqueness"),
						severity: 2,
						line: 5,
						column: 1,
						messageId: "duplicate",
						message:
							"`Input` repeats `Submit` — score 0.52 (structure 1.00, styles 0.39, behavior 1.00, accessibility 0.00, framework 0.14, name 0.05)",
					},
				],
			},
		];
		const model = createCliModel(report, "component-uniqueness");
		const row = model.getFindingsList().find((entry) => entry.left.name === "Input" && entry.right.name === "Submit");
		expect(row).toBeDefined();
		expect(row?.kind).toBe("duplicate");
		expect(row?.badge).toBe("Duplicates");
		expect(row?.score).toBe(0.52);
		expect(row?.left.line).toBe(5);
		expect(row?.left.path).toBe("apps/web-evals/src/components/ui/input.tsx");
		expect(row?.right).toEqual({ name: "Submit", path: "", line: 0 });

		model.openFinding(row?.id ?? "");
		expect(model.getScoreBreakdown()).toEqual([
			{ id: "structure", score: 1 },
			{ id: "styles", score: 0.39 },
			{ id: "behavior", score: 1 },
			{ id: "accessibility", score: 0 },
			{ id: "framework", score: 0.14 },
			{ id: "name", score: 0.05 },
		]);
		expect(model.getKind()).toBe("duplicate");
		expect(model.getTool()).toBe("component-uniqueness");
		expect(model.getCliOutput()).toBe(
			"`Input` repeats `Submit` — score 0.52 (structure 1.00, styles 0.39, behavior 1.00, accessibility 0.00, framework 0.14, name 0.05)",
		);
	});
});

// ── A GROUP MESSAGE AS THE MODEL READS IT ───────────────────────────────────
//
// The report of the stand run carries no group message yet (the tools print pairs
// today), so the two group cases are driven by a report that states one: the
// model must answer what the message says, in the order it says it.

const GROUP_REPORT: readonly EslintFile[] = [
	{
		filePath: "/work/apps/Jabberwock/src/a.ts",
		messages: [
			{
				ruleId: ruleIdOf("entities-uniqueness"),
				severity: 2,
				line: 3,
				column: 1,
				messageId: "groupOfDuplicates",
				message:
					"`A` is duplicated by `B` (src/b.ts:5), `C` (src/c.ts:9), `D` (src/d.ts:12) — group of 3 duplicates — score 0.66 (properties 0.82, methods 0.62)",
			},
			{
				ruleId: ruleIdOf("entities-uniqueness"),
				severity: 2,
				line: 30,
				column: 1,
				messageId: "duplicate",
				message: "`X` repeats `Y` — score 0.90 (properties 1.00)",
			},
		],
	},
];

describe("createCliModel over a group message", () => {
	it("answers the other members in the message's order, with their places", () => {
		const model = createCliModel(GROUP_REPORT, "entities-uniqueness");
		const group = model.getFindingsList()[0];
		expect(group?.kind).toBe("groupOfDuplicates");
		model.openFinding(group?.id ?? "");

		expect(model.getGroupMembers().map((member) => ({ index: member.index, name: member.name, path: member.path, line: member.line }))).toEqual([
			{ index: 1, name: "B", path: "src/b.ts", line: 5 },
			{ index: 2, name: "C", path: "src/c.ts", line: 9 },
			{ index: 3, name: "D", path: "src/d.ts", line: 12 },
		]);
	});

	it("answers the weakest pair's score and carries the message byte for byte", () => {
		const model = createCliModel(GROUP_REPORT, "entities-uniqueness");
		const group = model.getFindingsList()[0];
		model.openFinding(group?.id ?? "");

		expect(model.getBadge()).toBe("Group of duplicates");
		expect(group?.score).toBe(0.66);
		expect(model.getScoreBreakdown()).toEqual([
			{ id: "properties", score: 0.82 },
			{ id: "methods", score: 0.62 },
		]);
		expect(model.getGroupMessage()).toBe(GROUP_REPORT[0]?.messages[0]?.message);
		expect(model.getCliOutput()).toBe(model.getGroupMessage());
	});

	it("answers no members for a plain pair", () => {
		const model = createCliModel(GROUP_REPORT, "entities-uniqueness");
		const pair = model.getFindingsList()[1];
		expect(pair?.kind).toBe("duplicate");
		model.openFinding(pair?.id ?? "");

		expect(model.getGroupMembers()).toEqual([]);
		expect(model.getGroupMessage()).toBe("");
	});
});
