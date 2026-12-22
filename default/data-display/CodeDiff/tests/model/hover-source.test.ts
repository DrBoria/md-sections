// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure";
import { sceneOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene";
import { commitScene } from "@md-code/sections/default/data-display/CodeDiff/ribbon/svg";
import type { RibbonContext } from "@md-code/sections/default/data-display/CodeDiff/ribbon/context";
import type { ToneApi } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types";
import type { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/types";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types";
import { hoverSourceOf } from "@md-code/sections/default/data-display/CodeDiff/board/hooks/pointer";

// ── ONE UNIT LIGHTS, OR THE WHOLE BLOCK ────────────────────────────────────
//
// THE LAW: a pointer on a row or a word lights ONE unit — its full strip and its
// twin — while its block keeps the standing paint. Only a pointer on a block
// membership element (`data-ribbon-members`) burns every member. A hover on a
// ribbon path is a unit hover; the source is read from the DOM, never guessed
// from the id.

const SVG_NS = "http://www.w3.org/2000/svg";
const ROW = 18;
/** A row box's painted height (the inter-line gap keeps the last 2px free). */
const ROW_BODY = ROW - 2;
const UNITS = 6;
const CORRIDOR_LEFT = 100;
const CORRIDOR_RIGHT = 200;
const FILL = "rgba(255, 107, 107, 0.16)";
const HOT = "rgba(255, 107, 107, 0.5)";
const FILL_ALPHA = 0.16;
const HOT_ALPHA = 0.5;
const UNIT_HOVER_ID = "u2";
const BLOCK_HOVER_ID = "u0";

const columns: RibbonColumnBox[] = [
	{ id: "0", box: { top: 0, bottom: 1000, left: 0, right: CORRIDOR_LEFT } },
	{ id: "1", box: { top: 0, bottom: 1000, left: CORRIDOR_RIGHT, right: 300 } },
];

const columnBoxOf = (column: string): Box =>
	columns.find((entry) => entry.id === column)?.box ?? { top: 0, bottom: 0, left: 0, right: 0 };

/** Row `n` (1-based) sits at `(n − 1) * ROW`; every column spans its own box. */
const rowBox = (row: number, column: string): Box => {
	const columnBox = columnBoxOf(column);
	return { top: (row - 1) * ROW, bottom: (row - 1) * ROW + ROW_BODY, left: columnBox.left, right: columnBox.right };
};

const lookup: AnchorLookup = (column, id) => {
	const row = Number(id);
	return Number.isInteger(row) && row >= 1 && row <= UNITS ? rowBox(row, column) : null;
};

/** Unit `i` ties row `i + 1` on both columns — six units, one label, one block. */
const unit = (i: number): Ribbon => ({
	id: `u${i}`,
	tone: "duplicate",
	label: "u",
	ends: [
		{ column: "0", rows: [String(i + 1)] },
		{ column: "1", rows: [String(i + 1)] },
	],
});

const ribbons = Array.from({ length: UNITS }, (_, i) => unit(i));

const colour = { fill: FILL, hot: HOT };
const tone: ToneApi = {
	toneOf: () => "duplicate",
	colorOfKey: () => colour,
	fillOf: () => colour.fill,
	hotOf: () => colour.hot,
};
const ctxColumns: Column[] = columns.map((column) => ({
	id: column.id,
	rows: column.id === "0" ? ribbons.map((_, i) => ({ id: String(i + 1), text: `row ${i + 1}` })) : [],
}));

/** Commit ONE block of six units under the given hover facts. */
const committing = (hotRibbon: string | null, hotBlock: string | null): SVGSVGElement => {
	const ctx: RibbonContext = {
		ribbons,
		columns: ctxColumns,
		columnBoxes: columns,
		lookup,
		rowBoxes: ribbons.map((_, i) => rowBox(i + 1, "0")),
		rowHeight: ROW,
		tone,
		hotRibbon,
		hotBlock,
		hotRows: new Set<string>(),
		foldsOf: () => [],
	};
	const svg = document.createElementNS(SVG_NS, "svg");
	commitScene({
		svg,
		layers: { hints: null, blocks: null },
		scene: sceneOf(ctx),
		ctx,
	});
	return svg;
};

const hotIds = (svg: SVGSVGElement): string[] =>
	[...svg.querySelectorAll('[data-ribbon][data-hot="true"]')].map((group) => group.getAttribute("data-ribbon") ?? "");

/** The alpha a node declares for its whole subtree. */
const alphaOf = (node: Element | null): number => Number(node?.getAttribute("opacity") ?? 1);

/** The paint group a node is committed into (its opacity is the fill's alpha). */
const paintAlphaOf = (node: Element | null): number => alphaOf(node?.closest("[data-paint]") ?? null);

describe("a unit hover lights ONLY that unit", () => {
	const svg = committing(UNIT_HOVER_ID, null);

	it("marks exactly one unit hot", () => {
		expect(hotIds(svg)).toEqual([UNIT_HOVER_ID]);
	});

	it("burns the unit's WHOLE strip in the hot group — no body shape exists", () => {
		expect(svg.querySelectorAll("[data-block-plateau]").length).toBe(0);
		const hot = svg.querySelector(`[data-ribbon="${UNIT_HOVER_ID}"]`);
		expect(paintAlphaOf(hot)).toBeCloseTo(HOT_ALPHA, 9);
		expect(hot?.querySelectorAll("path").length).toBe(1);
	});

	it("splits exactly one unit into its own node", () => {
		expect(svg.querySelectorAll("[data-unit-hot]").length).toBe(1);
		expect(svg.querySelector("[data-unit-hot]")?.getAttribute("data-block")).toBe(UNIT_HOVER_ID);
	});

	it("keeps the hot paint group to that ONE unit: its one full strip", () => {
		const hot = [...svg.querySelectorAll("[data-paint]")].find((group) => alphaOf(group) === HOT_ALPHA);
		expect(hot).toBeDefined();
		expect(hot?.querySelectorAll("path").length).toBe(1);
		expect(hot?.querySelectorAll("[data-ribbon]").length).toBe(1);
	});

	it("keeps the other five members standing", () => {
		expect(hotIds(svg).length).toBe(1);
		expect(svg.querySelectorAll('[data-ribbon][data-hot="false"]').length).toBe(UNITS - 1);
	});
});

describe("a block membership hover lights the WHOLE block", () => {
	const svg = committing(BLOCK_HOVER_ID, BLOCK_HOVER_ID);

	it("marks every member hot", () => {
		expect(hotIds(svg)).toEqual(ribbons.map((ribbon) => ribbon.id));
	});

	it("puts every member's strip in the hot paint group, with no body shape", () => {
		expect(svg.querySelectorAll("[data-block-plateau]").length).toBe(0);
		for (const group of [...svg.querySelectorAll("[data-ribbon]")]) {
			expect(paintAlphaOf(group)).toBeCloseTo(HOT_ALPHA, 9);
		}
	});

	it("splits nothing out of a hot block", () => {
		expect(svg.querySelectorAll("[data-unit-hot]").length).toBe(0);
		expect(svg.querySelectorAll("[data-block]").length).toBe(1);
	});
});

describe("no hover keeps the whole block standing", () => {
	const svg = committing(null, null);

	it("marks nothing hot", () => {
		expect(hotIds(svg)).toEqual([]);
	});

	it("keeps every strip in the standing paint group", () => {
		expect(svg.querySelectorAll("[data-block-plateau]").length).toBe(0);
		for (const group of [...svg.querySelectorAll("[data-ribbon]")]) {
			expect(paintAlphaOf(group)).toBeCloseTo(FILL_ALPHA, 9);
		}
	});

	it("splits nothing into a unit node", () => {
		expect(svg.querySelectorAll("[data-unit-hot]").length).toBe(0);
	});
});

describe("hoverSourceOf reads the shape the pointer is on", () => {
	const svg = committing(null, null);

	it("names a member-chain element as a block hover", () => {
		const body = document.createElementNS(SVG_NS, "path");
		body.setAttribute("data-ribbon-members", "u0 u1");
		expect(hoverSourceOf(body)).toBe("block");
	});

	it("paints no caption: the ribbon is only its strip", () => {
		expect(svg.querySelector("[data-caption]")).toBeNull();
		expect(svg.querySelectorAll("text").length).toBe(0);
	});

	it("names a sleeve as a unit hover", () => {
		const sleeve = svg.querySelector('[data-ribbon="u3"] path');
		expect(sleeve).not.toBeNull();
		expect(sleeve === null ? null : hoverSourceOf(sleeve)).toBe("unit");
	});

	it("names nothing outside the ribbon shapes", () => {
		expect(hoverSourceOf(document.createElement("div"))).toBeNull();
	});
});
