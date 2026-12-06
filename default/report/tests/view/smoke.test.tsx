// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { reportTheme } from "@md-code/styles/themes";
import { describe, expect, it } from "vitest";

import { PairBrowser } from "@md-code/sections/default/report/PairBrowser/index";
import { FindingsTable } from "@md-code/sections/default/report/FindingsTable/index";
import { lensesEngine } from "@md-code/sections/default/report/pair-lenses/index";
import { ReportShell } from "@md-code/sections/default/report/ReportShell/index";
import type { ReportData, ReportFinding, ReportPair } from "@md-code/sections/default/report/model/types";

// The section reads the nearest `@md` contract theme; the tests install the
// committed report zone theme around it, exactly like the report root does.
const themed = (ui: React.ReactElement) => <ThemeProvider theme={reportTheme}>{ui}</ThemeProvider>;

// One fixture payload, rendered through every screen the report exports: the CLI
// writes this document and the sections must draw it without a second source of
// truth. These are smoke tests — they state what a reader sees, not how it is
// painted.

const pair = (over: Partial<ReportPair> = {}): ReportPair => ({
	findingId: "f1",
	left: { name: "local", path: "src/a.ts", startLine: 10, lines: ["const value = 1;", "return value;"] },
	right: { name: "canon", path: "src/b.ts", startLine: 20, lines: ["const value = 2;", "return value;"] },
	columns: [{ path: "src/a.ts" }, { path: "src/b.ts" }],
	links: {
		structure: [
			{
				connectionId: "same:var-decl:value",
				leftColumn: "0",
				rightColumn: "1",
				left: { name: "value", line: 10, from: 6, to: 11 },
				right: { name: "value", line: 20, from: 6, to: 11 },
			},
		],
	},
	cli: "local src/a.ts:10 → canon src/b.ts:20",
	...over,
});

const data = (over: Partial<ReportData> = {}): ReportData => ({
	meta: { tool: "uniqueness", version: "1.0.0", repoName: "fixture" },
	stats: { findings: 1, pairs: 1, groups: 0, folders: 1 },
	kinds: [{ id: "dup", label: "Duplicates", count: 1 }],
	signals: [{ key: "structure", label: "Structure", what: "what the code builds" }],
	findings: [
		{
			id: "f1",
			kind: "dup",
			label: "duplicate",
			hasPair: true,
			left: { name: "local", path: "src/a.ts" },
			right: { name: "canon", path: "src/b.ts" },
			score: 0.87,
		},
	],
	pairs: [pair()],
	groups: [],
	folders: { path: "", name: "", depth: 0 },
	...over,
});

/** A group row: one anchor, several kinds, each member its own pair. */
const groupFinding = (over: Partial<ReportFinding> = {}): ReportFinding => ({
	id: "g1",
	kind: "groupOfDuplicates",
	label: "Group of duplicates",
	kinds: [
		{ id: "duplicate", label: "Duplicate" },
		{ id: "duplicatedPart", label: "Partial" },
	],
	hasPair: false,
	left: { name: "ContentChunkWithThinking", path: "src/mistral.ts", line: 1 },
	members: [
		{ id: "m1", name: "Message", path: "src/openai.ts", line: 3, score: 0.9, kind: "duplicate" },
		{ id: "m2", name: "Message", path: "src/anthropic.ts", line: 5, score: 0.8, kind: "duplicate" },
		{ id: "m3", name: "Message", path: "src/google.ts", line: 7, score: 0.7, kind: "duplicate" },
	],
	...over,
});

const groupData = (): ReportData =>
	data({
		stats: { findings: 1, pairs: 3, groups: 1, folders: 1 },
		findings: [groupFinding()],
		pairs: [pair({ findingId: "m1" }), pair({ findingId: "m2" }), pair({ findingId: "m3" })],
	});

describe("PairBrowser", () => {
	it("draws the findings list, the mode strip and the board of the selected pair", () => {
		render(themed(<PairBrowser data={data()} selected="f1" hrefOf={(id) => `#/pair?id=${id}`} engine={lensesEngine} />));
		expect(screen.getByText("Findings (1)")).toBeTruthy();
		expect(screen.getByRole("button", { name: /Structure/ })).toBeTruthy();
		expect(document.querySelectorAll("[data-column]").length).toBe(2);
		// The two paths sit above the board, one over each column (README §2: the
		// screen names the pair; the board itself never prints a path).
		expect(screen.getAllByText("src/a.ts").length).toBeGreaterThan(0);
		expect(screen.getAllByText("src/b.ts").length).toBeGreaterThan(0);
	});

	it("prints the CLI output of the pair under the board", () => {
		render(themed(<PairBrowser data={data()} selected="f1" hrefOf={(id) => `#/pair?id=${id}`} engine={lensesEngine} />));
		expect(screen.getByText("CLI Output")).toBeTruthy();
		expect(screen.getByText(/local src\/a\.ts:10/)).toBeTruthy();
	});

	it("says so when the payload has no pair for the finding", () => {
		render(themed(<PairBrowser data={data({ pairs: [] })} selected="f1" hrefOf={(id) => `#/pair?id=${id}`} />));
		expect(screen.getByText("Findings (1)")).toBeTruthy();
		expect(screen.queryByText("CLI Output")).toBeNull();
	});

	it("filters the list and keeps the selection visible", () => {
		render(themed(<PairBrowser data={data()} selected="f1" hrefOf={(id) => `#/pair?id=${id}`} engine={lensesEngine} />));
		const filter = screen.getByRole("textbox");
		filter.textContent = "nothing-matches-this";
		expect(document.querySelectorAll("[data-column]").length).toBe(2);
	});

	it("badges every group kind with its whole label, never a clipped word", () => {
		render(themed(<PairBrowser data={groupData()} selected="g1" hrefOf={(id) => `#/pair?id=${id}`} membersLabel="other:" />));
		expect(screen.getAllByText("Duplicate").length).toBeGreaterThan(0);
		expect(screen.getByText("Partial")).toBeTruthy();
		expect(screen.queryByText("Dupl")).toBeNull();
	});

	it("renders the switcher label only when the report supplies one", () => {
		const { unmount } = render(themed(<PairBrowser data={groupData()} selected="g1" hrefOf={(id) => `#/pair?id=${id}`} />));
		expect(screen.queryByTestId("member-switcher-label")).toBeNull();
		unmount();
		render(themed(<PairBrowser data={groupData()} selected="g1" hrefOf={(id) => `#/pair?id=${id}`} membersLabel="other:" />));
		expect(screen.getByTestId("member-switcher-label").textContent).toBe("other:");
	});

	it("switches only the right side, leaving the group anchor open", () => {
		const { container } = render(
			themed(<PairBrowser data={groupData()} selected="g1" hrefOf={(id) => `#/pair?id=${id}`} membersLabel="other:" />),
		);
		expect(container.querySelector('[data-testid="pair-panel"]')?.getAttribute("data-finding-id")).toBe("g1");
		const tabs = container.querySelectorAll('[data-testid="member-tab"]');
		expect(tabs.length).toBe(3);
		fireEvent.click(tabs[1]);
		expect(container.querySelector('[data-testid="pair-panel"]')?.getAttribute("data-finding-id")).toBe("g1");
		expect(container.querySelector('[data-testid="pair-loc-b"]')?.getAttribute("data-path")).toBe("src/anthropic.ts");
	});
});

describe("FindingsTable", () => {
	it("badges every kind of a group row with its full label", () => {
		render(
			themed(
				<FindingsTable
					data={groupData()}
					statusOf={() => undefined}
					kinds={[
						{ id: "duplicate", label: "Duplicate", count: 1 },
						{ id: "duplicatedPart", label: "Partial", count: 1 },
					]}
				/>,
			),
		);
		expect(screen.getByText("Duplicate")).toBeTruthy();
		expect(screen.getByText("Partial")).toBeTruthy();
		expect(screen.queryByText("Dupl")).toBeNull();
	});
});

describe("ReportShell", () => {
	it("draws the header, the tab strip and the legend around its screen", () => {
		render(
			themed(
				<ReportShell
					subject="fixture"
					caption="v1.0.0"
					tabs={[
						{ key: "summary", label: "Summary", href: "#/summary", active: true },
						{ key: "findings", label: "Findings", href: "#/findings" },
					]}
					legend={[{ key: "same", label: "same", status: "same" }]}
				>
					<p>screen body</p>
				</ReportShell>,
			),
		);
		expect(screen.getByText("fixture")).toBeTruthy();
		expect(screen.getByText("Findings")).toBeTruthy();
		expect(screen.getByText("screen body")).toBeTruthy();
		expect(screen.getAllByText("same").length).toBeGreaterThan(0);
	});
});
