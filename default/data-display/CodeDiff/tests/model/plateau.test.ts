import { describe, expect, it } from "vitest";
import { measureRibbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure";
import { positionRibbons } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types";

// ONE SLOT PER BLOCK: lanes that cover EXACTLY the same rows on every column
// and share the tone and label share ONE slot band. They keep their own chains
// (ids, ends, connectors) — the pairing law is untouched. The same label on
// different rows never merges.

const ROW = 18;
const columns: RibbonColumnBox[] = [
	{ id: "0", box: { top: 0, bottom: 1000, left: 0, right: 100 } },
	{ id: "1", box: { top: 0, bottom: 1000, left: 200, right: 300 } },
];

const rowBox = (row: number, column: string): Box => ({
	top: row * ROW,
	bottom: row * ROW + ROW - 2,
	left: column === "0" ? 0 : 200,
	right: column === "0" ? 100 : 300,
});
const lookup: AnchorLookup = (column, id) => {
	const n = Number(id);
	return Number.isInteger(n) && n >= 1 && n <= 8 ? rowBox(n - 1, column) : null;
};

const lane = (id: string, row: string, over: Partial<Ribbon> = {}): Ribbon => ({
	id,
	tone: "duplicate",
	label: "return",
	ends: [
		{ column: "0", rows: [row] },
		{ column: "1", rows: [row] },
	],
	...over,
});

const measure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
	measureRibbon({
		ribbon,
		columns,
		lookup,
		rowHeight: ROW,
		shift,
		...(thickness === undefined ? {} : { thickness }),
		...(plateau === undefined ? {} : { plateau }),
	});

const placedOf = (ribbons: readonly Ribbon[]) =>
	// ONE grouping law: walls and keys decide the blocks (no modes, no folds
	// here), so these cases assert the PLATEAU GEOMETRY contract (one plateau
	// per block, hug its rows, never bridge a wall).
	positionRibbons(
		ribbons.map((ribbon) => ({ ribbon, shape: measure(ribbon, 0)! })),
		measure,
		ROW,
		undefined,
		() => [],
	);

describe("(c) the same label on different rows gives separate slots", () => {
	const ribbons = [lane("a", "1"), lane("b", "2"), lane("c", "3")];
	const placed = placedOf(ribbons);

	it("gives each lane its own slot (the label is not the key across rows)", () => {
		for (let i = 0; i < placed.length; i += 1)
			for (let j = i + 1; j < placed.length; j += 1) {
				const a = placed[i]!.slot;
				const b = placed[j]!.slot;
				expect(a.top < b.bottom && b.top < a.bottom).toBe(false);
			}
	});

	it("keeps every chain's ends and id unchanged (per-chain connectors)", () => {
		expect(placed.map((p) => p.ribbon.id)).toEqual(["a", "b", "c"]);
		placed.forEach((p, i) => {
			expect(p.ribbon.ends).toEqual(ribbons[i]!.ends);
			expect(p.shape.connectors.length).toBe(1);
		});
	});
});

describe("identical ends, tone and label share ONE slot", () => {
	const ribbons = [
		lane("a", "1", { label: "return" }),
		lane("b", "1", { label: "return" }),
		lane("c", "1", { label: "return" }),
	];
	const placed = placedOf(ribbons);

	it("assigns all three the SAME slot (one band, never stacked)", () => {
		const first = placed[0]!.slot;
		for (const p of placed) {
			expect(p.slot.top).toBe(first.top);
			expect(p.slot.bottom).toBe(first.bottom);
		}
	});
});

describe("same label but non-adjacent lanes stay separate slots", () => {
	const ribbons = [lane("a", "1"), lane("b", "6")];
	const placed = placedOf(ribbons);

	it("does not merge lanes whose rows are far apart", () => {
		expect(placed[0]!.slot.top).not.toBe(placed[1]!.slot.top);
	});
});

// ── THE PLATEAU HUGS ITS ROWS ──────────────────────────────────────────────
//
// A shared plateau is exactly as tall as the rows it covers. It must never grow
// a headroom band of its own (the packing band adds headroom OUTSIDE it), and
// two lanes may only share it when their rows are truly adjacent — no skipped
// row, and no gap on either side.

/** Full-height row boxes: the union of two adjacent rows is exactly 2×ROW. */
const tallBox = (index: number, column: string): Box => ({
	top: index * ROW,
	bottom: index * ROW + ROW,
	left: column === "0" ? 0 : 200,
	right: column === "0" ? 100 : 300,
});
const tallLookup: AnchorLookup = (column, id) => {
	const n = Number(id);
	return Number.isInteger(n) && n >= 1 && n <= 8 ? tallBox(n - 1, column) : null;
};
const tallMeasure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
	measureRibbon({
		ribbon,
		columns,
		lookup: tallLookup,
		rowHeight: ROW,
		shift,
		...(thickness === undefined ? {} : { thickness }),
		...(plateau === undefined ? {} : { plateau }),
	});
const tallPlaced = (ribbons: readonly Ribbon[]) =>
	positionRibbons(
		ribbons.map((ribbon) => ({ ribbon, shape: tallMeasure(ribbon, 0)! })),
		tallMeasure,
		ROW,
		undefined,
		() => [],
	);

describe("(Z2) a shared plateau is exactly as tall as its member rows", () => {
	const shared = [
		{ column: "0", rows: ["1", "2"] },
		{ column: "1", rows: ["1", "2"] },
	];
	const ribbons = [lane("a", "1", { ends: shared }), lane("b", "1", { ends: shared })];
	const placed = tallPlaced(ribbons);
	const height = placed[0]!.slot.bottom - placed[0]!.slot.top;

	it("a 2-row group's plateau height is 2×rowHeight (±1), never more", () => {
		expect(placed[0]!.slot.top).toBe(placed[1]!.slot.top);
		expect(placed[0]!.slot.bottom).toBe(placed[1]!.slot.bottom);
		expect(Math.abs(height - 2 * ROW)).toBeLessThanOrEqual(1);
		expect(height).toBeLessThanOrEqual(2 * ROW + 1);
	});

	it("keeps both units' own strips (nothing merges their geometry)", () => {
		for (const entry of placed) expect(entry.shape.connectors.length).toBe(1);
	});
});

describe("(Z2) different rows never share a slot, adjacent or far apart", () => {
	it("rows 1 and 3 (one uncovered row) get two slots", () => {
		const placed = tallPlaced([lane("a", "1"), lane("b", "3")]);
		expect(placed[0]!.slot.top).not.toBe(placed[1]!.slot.top);
	});

	it("rows 1 and 4 (two uncovered rows) get two distinct slots", () => {
		const placed = tallPlaced([lane("a", "1"), lane("b", "4")]);
		expect(placed[0]!.slot.top).not.toBe(placed[1]!.slot.top);
	});
});

describe("(Z2) the wall follows a unit's FIRST interval, not its widest column", () => {
	// Column 0 rows 1↔2 are adjacent; column 1 rows 1↔6 are six rows apart. The
	// wall is one shared vertical axis, so b starts in the same wall as a: both
	// share ONE plateau, measured from their REAL rows.
	const a: Ribbon = {
		id: "a",
		tone: "duplicate",
		label: "return",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: ["1"] },
		],
	};
	const b: Ribbon = {
		id: "b",
		tone: "duplicate",
		label: "return",
		ends: [
			{ column: "0", rows: ["2"] },
			{ column: "1", rows: ["6"] },
		],
	};
	const placed = tallPlaced([a, b]);

	it("keeps two slots (their ends differ on both columns)", () => {
		expect(placed[0]!.slot.top).not.toBe(placed[1]!.slot.top);
	});
});

describe("(Z2) a synthetic gap tip does not inflate the plateau", () => {
	// A ONE-SIDED lane's synthetic gap end can sit far from its real row (it hugs
	// the opposite block). The shared plateau must be measured from the REAL
	// rows only, so two adjacent one-sided lanes give a 2-row-tall plateau.
	const realEnds = [{ column: "0", rows: ["1", "2"] }];
	const laneOne: Ribbon = { id: "one", tone: "unique", label: "property", ends: realEnds };
	const laneTwo: Ribbon = { id: "two", tone: "unique", label: "property", ends: realEnds };
	// Column 1 has a far block (rows 1..8) the gap tips hug.
	const blockLookup: AnchorLookup = (column, id) => {
		const n = Number(id);
		return Number.isInteger(n) && n >= 1 && n <= 8 ? tallBox(n - 1, column) : null;
	};
	const measureWith = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
		measureRibbon({
			ribbon,
			columns,
			lookup: blockLookup,
			rowHeight: ROW,
			shift,
			placed: new Map<string, readonly string[]>([["1", ["1", "2", "3", "4", "5", "6", "7", "8"]]]),
			...(thickness === undefined ? {} : { thickness }),
			...(plateau === undefined ? {} : { plateau }),
		});
	const placed = positionRibbons(
		[laneOne, laneTwo].map((ribbon) => ({ ribbon, shape: measureWith(ribbon, 0)! })),
		measureWith,
		ROW,
		undefined,
		() => [],
	);

	it("heights the plateau from the real rows, not the gap tips", () => {
		const height = placed[0]!.slot.bottom - placed[0]!.slot.top;
		expect(Math.abs(height - 2 * ROW)).toBeLessThanOrEqual(1);
	});
});
