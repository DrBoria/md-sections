// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { measureRibbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure";
import { positionRibbons } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position";
import type { Positioned } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position";
import { blockGroups } from "@md-code/sections/default/data-display/CodeDiff/ribbon/plateau";
import { sceneOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene";
import { commitScene } from "@md-code/sections/default/data-display/CodeDiff/ribbon/svg";
import type { RibbonContext } from "@md-code/sections/default/data-display/CodeDiff/ribbon/context";
import type { ToneApi } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone";
import type { MeasuredRibbon, Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types";
import type { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/types";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types";

// ── ONE BLOCK, ONE MEMBERSHIP, ONE ALPHA ───────────────────────────────────
//
// A block of N units is ONE membership group and ONE colour group — never a
// shared "body" shape: every unit paints its OWN full connector strip (the
// smooth corridor path), and the colour group's single `opacity` is what keeps
// crossing strips from stacking their alpha. There is no plateau body and no
// sleeve cut: the strip is one unbroken shape from column edge to column edge.

const ROW = 18;
/** A row box's painted height (the inter-line gap keeps the last 2px free). */
const ROW_BODY = ROW - 2;
const UNITS = 6;
const CORRIDOR_LEFT = 100;
const CORRIDOR_RIGHT = 200;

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
	id: `x${i}`,
	tone: "duplicate",
	label: "x",
	ends: [
		{ column: "0", rows: [String(i + 1)] },
		{ column: "1", rows: [String(i + 1)] },
	],
});

const measure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number): MeasuredRibbon | null =>
	measureRibbon({
		ribbon,
		columns,
		lookup,
		rowHeight: ROW,
		shift,
		...(thickness === undefined ? {} : { thickness }),
		...(plateau === undefined ? {} : { plateau }),
	});

const ribbons = Array.from({ length: UNITS }, (_, i) => unit(i));

const placedOf = (source: readonly Ribbon[]): Positioned[] =>
	positionRibbons(
		source
			.map((ribbon) => ({ ribbon, shape: measure(ribbon, 0) }))
			.filter((entry): entry is { ribbon: Ribbon; shape: MeasuredRibbon } => entry.shape !== null),
		measure,
		ROW,
		undefined,
		() => [],
	);

const placed = placedOf(ribbons);

describe("a block is one membership group and every unit paints its full strip", () => {
	it("folds the six units into exactly ONE block with six members", () => {
		const blocks = blockGroups(placed, { hotRibbon: null, hotBlock: null });
		expect(blocks.length).toBe(1);
		expect(blocks[0]?.members.length).toBe(UNITS);
		expect(blocks[0]?.hot).toBe(false);
	});

	it("gives every unit ONE connector: the unbroken corridor strip, outer edge to outer edge", () => {
		for (const entry of placed) {
			expect(entry.shape.connectors.length).toBe(1);
			const path = entry.shape.connectors[0]?.path ?? "";
			expect(path).toContain(" C ");
			expect(path.startsWith("M 0 ")).toBe(true);
			expect(path.endsWith("Z")).toBe(true);
		}
	});

	it("gives a lone unit the same one-connector strip", () => {
		const solo = placedOf([unit(0)]);
		expect(solo[0]?.shape.connectors.length).toBe(1);
	});

	it("keeps the block standing when a MEMBER is the chain under the pointer", () => {
		// THE LAW: a unit hover lights that ONE unit; only the block channel
		// (`hotBlock`) burns the whole block.
		expect(blockGroups(placed, { hotRibbon: "x3", hotBlock: null })[0]?.hot).toBe(false);
	});

	it("marks the block hot when the block channel names a member", () => {
		const blocks = blockGroups(placed, { hotRibbon: "x3", hotBlock: "x3" });
		expect(blocks.length).toBe(1);
		expect(blocks[0]?.hot).toBe(true);
	});
});

describe("committed scene: one block, six ribbon paths, no body shape", () => {
	const colour = { fill: "rgba(255,107,107,0.16)", hot: "rgba(255,107,107,0.5)" };
	const tone: ToneApi = {
		toneOf: () => "duplicate",
		colorOfKey: () => colour,
		fillOf: () => colour.fill,
		hotOf: () => colour.hot,
	};
	const cols: Column[] = columns.map((column) => ({
		id: column.id,
		rows: column.id === "0" ? ribbons.map((_, i) => ({ id: String(i + 1), text: `row ${i + 1}` })) : [],
	}));

	const ctx: RibbonContext = {
		ribbons,
		columns: cols,
		columnBoxes: columns,
		lookup,
		rowBoxes: Array.from({ length: UNITS }, (_, i) => rowBox(i + 1, "0")),
		rowHeight: ROW,
		tone,
		hotRibbon: null,
		hotBlock: null,
		hotRows: new Set<string>(),
		foldsOf: () => [],
	};

	it("writes one block group and six ribbon groups, each with its full strip path", () => {
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		const scene = sceneOf(ctx);
		commitScene({ svg, layers: { hints: null, blocks: null }, scene, ctx });
		expect(svg.querySelectorAll("[data-block]").length).toBe(1);
		expect(svg.querySelectorAll("[data-block-plateau]").length).toBe(0);
		expect(svg.querySelectorAll("[data-ribbon]").length).toBe(UNITS);
		for (const group of [...svg.querySelectorAll("[data-ribbon]")]) {
			const path = group.querySelector("path");
			expect(path).not.toBeNull();
			const entry = placed.find((candidate) => candidate.ribbon.id === group.getAttribute("data-ribbon"));
			expect(path?.getAttribute("d")).toBe(entry?.shape.connectors[0]?.path);
		}
	});
});
