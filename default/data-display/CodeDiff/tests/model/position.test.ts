import { describe, expect, it } from "vitest";
import { measureRibbon, LABEL_THICKNESS } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure";
import { positionRibbons } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types";

// ONE LANE, ONE SLOT: lanes whose rows coincide get disjoint slot bands. The
// position hook packs the lanes into a bounded slot; both ends stay on their
// rows and the strip itself is drawn along them.

const ROW = 18;
const box = (top: number, left = 0, right = 100): Box => ({ top, bottom: top + ROW - 2, left, right });

const columns: RibbonColumnBox[] = [
	{ id: "0", box: { top: 0, bottom: 1000, left: 0, right: 100 } },
	{ id: "1", box: { top: 0, bottom: 1000, left: 200, right: 300 } },
];

// Four lanes over the SAME two rows — the crowded-corridor case.
const lookup: AnchorLookup = (column, id) =>
	id === "1" || id === "2" ? box((Number(id) - 1) * ROW, column === "0" ? 0 : 200, column === "0" ? 100 : 300) : null;

const lane = (id: string): Ribbon => ({
	id,
	label: id,
	tone: "duplicate",
	ends: [
		{ column: "0", rows: ["1", "2"] },
		{ column: "1", rows: ["1", "2"] },
	],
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

const overlaps = (a: { top: number; bottom: number }, b: { top: number; bottom: number }): boolean =>
	a.top < b.bottom && b.top < a.bottom;

describe("positionRibbons (slot allocation)", () => {
	const ribbons = [lane("a"), lane("b"), lane("c"), lane("d")];
	// map passes (value, index, array) — take only the ribbon, or the index
	// becomes the shift.
	const natural = ribbons.map((ribbon) => ({ ribbon, shape: measure(ribbon, 0)! }));
	const placed = positionRibbons(natural, measure, ROW, undefined, () => []);

	it("gives every lane its own plateau slot (no two slots overlap)", () => {
		for (let i = 0; i < placed.length; i += 1) {
			for (let j = i + 1; j < placed.length; j += 1) {
				expect(overlaps(placed[i]!.slot, placed[j]!.slot)).toBe(false);
			}
		}
	});

	it("every lane keeps its natural thickness inside its own slot", () => {
		for (const p of placed) expect(p.slot.bottom - p.slot.top).toBeCloseTo(16, 6);
	});

	it("the ribbon's row coverage stays at the measured rows", () => {
		for (const p of placed) {
			for (const connector of p.shape.connectors) {
				const ys = connector.path.split(/[MCZL]\s*/).flatMap((piece) => {
					const parts = piece
						.trim()
						.split(/[\s,]+/)
						.map(Number)
						.filter((n) => Number.isFinite(n));
					return parts.length >= 2 ? [parts[1] ?? 0] : [];
				});
				// Ends stay on their rows; a packed plateau may sit at most one
				// rowHeight above the span (bounded packing, never a staircase).
				expect(Math.min(...ys)).toBeGreaterThanOrEqual(-ROW);
				expect(Math.min(...ys)).toBeLessThanOrEqual(2 * ROW);
			}
		}
	});

	it("every slot stays inside the bounded span (never displaced off-board)", () => {
		// spanTop..spanBottom of these lanes is 0..2*ROW; the packer may use one
		// rowHeight of headroom above and below, never more.
		for (const p of placed) {
			expect(p.slot.top).toBeGreaterThanOrEqual(-ROW);
			expect(p.slot.bottom).toBeLessThanOrEqual(2 * ROW + ROW);
		}
	});

	it("a lone lane keeps its natural position (shift 0)", () => {
		const single = positionRibbons(
			[{ ribbon: lane("solo"), shape: measure(lane("solo"), 0)! }],
			measure,
			ROW,
			undefined,
			() => [],
		);
		expect(single[0]?.shift).toBe(0);
	});
});

/** Split an SVG path into (x,y) coordinate pairs (per command piece). */
const pointsOf = (path: string): { x: number; y: number }[] =>
	path.split(/[MCZL]\s*/).flatMap((piece) => {
		const parts = piece
			.trim()
			.split(/[\s,]+/)
			.map(Number)
			.filter((n) => Number.isFinite(n));
		const out: { x: number; y: number }[] = [];
		for (let i = 0; i + 1 < parts.length; i += 2) out.push({ x: parts[i] ?? 0, y: parts[i + 1] ?? 0 });
		return out;
	});

describe("(a) 6 lanes on the same two rows get 6 disjoint, bounded slots", () => {
	// Unlabeled (red) lanes: thickness 6, so six of them fit the two rows plus
	// one rowHeight of headroom. The OLD allocator staircased them far below.
	const plain = (id: string): Ribbon => ({
		id,
		tone: "duplicate",
		ends: [
			{ column: "0", rows: ["1", "2"] },
			{ column: "1", rows: ["1", "2"] },
		],
	});
	const ribbons = Array.from({ length: 6 }, (_, i) => plain(`p${i}`));
	const natural = ribbons.map((ribbon) => ({ ribbon, shape: measure(ribbon, 0)! }));
	const placed = positionRibbons(natural, measure, ROW, undefined, () => []);
	const spanTop = 0;
	const spanBottom = 2 * ROW - 2; // box of rows 1..2: 0 .. 34

	it("slots are pairwise disjoint", () => {
		for (let i = 0; i < placed.length; i += 1) {
			for (let j = i + 1; j < placed.length; j += 1) {
				expect(overlaps(placed[i]!.slot, placed[j]!.slot)).toBe(false);
			}
		}
	});

	it("all slots stay within [rowTop − rowHeight, rowBottom + rowHeight] (no staircase, no dive)", () => {
		for (const p of placed) {
			expect(p.slot.top).toBeGreaterThanOrEqual(spanTop - ROW);
			expect(p.slot.bottom).toBeLessThanOrEqual(spanBottom + ROW);
		}
		const maxBottom = Math.max(...placed.map((p) => p.slot.bottom));
		expect(maxBottom).toBeLessThanOrEqual(spanBottom + ROW);
	});
});

describe("(c) a crowded corridor fits inside the band — never displaces lanes off-board", () => {
	// 10 labeled lanes over 8 rows at rowHeight 14. Without board bounds the
	// band is span ± one rowHeight of headroom (142px). Ten readable floors are
	// 140px: they fit once the 2px gaps close, so the one fit law keeps every
	// caption and sacrifices only the gaps. The band never grows.
	const CROWD_ROW = 14;
	const rowBox = (top: number, column: string): Box => ({
		top,
		bottom: top + CROWD_ROW - 2,
		left: column === "0" ? 0 : 200,
		right: column === "0" ? 100 : 300,
	});
	const crowdLookup: AnchorLookup = (column, id) =>
		id === "1" && column === "0"
			? rowBox(0, "0")
			: column === "1" && Number(id) >= 1 && Number(id) <= 8
				? rowBox((Number(id) - 1) * CROWD_ROW, "1")
				: null;
	const labelled = (id: string, right: string): Ribbon => ({
		id,
		label: id,
		tone: "duplicate",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: [right] },
		],
	});
	const ribbons = Array.from({ length: 10 }, (_, i) => labelled(`c${i}`, String((i % 8) + 1)));
	const crowdMeasure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
		measureRibbon({
			ribbon,
			columns,
			lookup: crowdLookup,
			rowHeight: CROWD_ROW,
			shift,
			...(thickness === undefined ? {} : { thickness }),
			...(plateau === undefined ? {} : { plateau }),
		});
	const natural = ribbons.map((ribbon) => ({ ribbon, shape: crowdMeasure(ribbon, 0)! }));
	const spanTop = 0;
	const spanBottom = 7 * CROWD_ROW + (CROWD_ROW - 2); // 110
	const headroom = Math.max(CROWD_ROW, LABEL_THICKNESS);
	const placed = positionRibbons(natural, crowdMeasure, CROWD_ROW, undefined, () => []);

	it("packs disjoint slots, all inside the bounded span", () => {
		for (let i = 0; i < placed.length; i += 1) {
			for (let j = i + 1; j < placed.length; j += 1) {
				expect(overlaps(placed[i]!.slot, placed[j]!.slot)).toBe(false);
			}
		}
		for (const p of placed) {
			expect(p.slot.top).toBeGreaterThanOrEqual(spanTop - headroom);
			expect(p.slot.bottom).toBeLessThanOrEqual(spanBottom + headroom);
		}
	});

	it("the stack closes its gaps and every lane keeps its natural thickness inside the band", () => {
		// 10 labeled lanes × 14px = 140px, which fits the 142px band once the
		// 2px gaps close.
		expect(placed.length).toBe(10);
		for (const p of placed) {
			expect(p.slot.bottom - p.slot.top).toBeCloseTo(14, 6);
			expect(p.slot.top).toBeGreaterThanOrEqual(spanTop - headroom);
			expect(p.slot.bottom).toBeLessThanOrEqual(spanBottom + headroom);
		}
	});
});

describe("(d) the strip's straight run spans the middle of the corridor", () => {
	const labelled: Ribbon = {
		id: "mid",
		label: "mid",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: ["1"] },
		],
	};
	const shape = measure(labelled, 0);
	const points = pointsOf(shape?.connectors[0]?.path ?? "");
	// The corridor is ax..bx = 100..200 → 100px wide; the middle 60% is 60px.
	const width = 100;

	it("has a horizontal segment at nodeY covering ≥50% of the corridor", () => {
		let longest = 0;
		for (let i = 0; i < points.length; i += 1) {
			for (let j = i + 1; j < points.length; j += 1) {
				const a = points[i]!;
				const b = points[j]!;
				if (Math.abs(a.y - b.y) < 0.01) longest = Math.max(longest, Math.abs(a.x - b.x));
			}
		}
		expect(longest).toBeGreaterThanOrEqual(width * 0.5);
	});
});

describe("(e) a crowded corridor near the board top never escapes above/below the rows", () => {
	// A labelled lane (thickness 14 at rowHeight 14) centred on the FIRST row
	// (top 0, height 12) has a natural top of 6 - 7 = -1: it starts ABOVE the
	// first row. The board bounds must HARD-CLAMP the span so no slot's top dips
	// below the first row and none dips below the last.
	const SMALL_ROW = 14;
	const boardBox = (top: number, column: string): Box => ({
		top,
		bottom: top + SMALL_ROW - 2,
		left: column === "0" ? 0 : 200,
		right: column === "0" ? 100 : 300,
	});
	// Three rows visible; the lanes hug the FIRST row only.
	const topLookup: AnchorLookup = (column, id) => (id === "1" ? boardBox(0, column) : null);
	const nearTop = (id: string): Ribbon => ({
		id,
		label: id,
		tone: "duplicate",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: ["1"] },
		],
	});
	const bounds = { top: 0, bottom: 3 * SMALL_ROW };
	const topMeasure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
		measureRibbon({
			ribbon,
			columns,
			lookup: topLookup,
			rowHeight: SMALL_ROW,
			shift,
			...(thickness === undefined ? {} : { thickness }),
			...(plateau === undefined ? {} : { plateau }),
		});

	it("with board bounds, no slot.top < firstRowTop and no slot.bottom > lastRowBottom", () => {
		const ribbons = [nearTop("a"), nearTop("b")];
		const natural = ribbons.map((ribbon) => ({ ribbon, shape: topMeasure(ribbon, 0)! }));
		const placed = positionRibbons(natural, topMeasure, SMALL_ROW, bounds, () => []);
		for (const p of placed) {
			expect(p.slot.top).toBeGreaterThanOrEqual(bounds.top);
			expect(p.slot.bottom).toBeLessThanOrEqual(bounds.bottom);
		}
	});

	it("without bounds the first slot would dip above the first row (the bug being clamped)", () => {
		const ribbons = [nearTop("solo")];
		const natural = ribbons.map((ribbon) => ({ ribbon, shape: topMeasure(ribbon, 0)! }));
		const unbounded = positionRibbons(natural, topMeasure, SMALL_ROW, undefined, () => []);
		expect(unbounded[0]!.slot.top).toBeLessThan(bounds.top);
	});
});

describe("(f) the band NEVER grows: 12 labeled lanes, 148px of rows → one fit law", () => {
	// W1a — the band is the REAL ROWS. Growth below the last row created a
	// phantom scroll range that detached ribbons from their rows. Now the ONE
	// fit law shrinks every slot proportionally — nothing leaves the band.
	const BROW = 14;
	const TOP = 360;
	const BOTTOM = 508;
	const bounds = { top: TOP, bottom: BOTTOM };
	const bbox = (top: number, column: string): Box => ({
		top,
		bottom: top + BROW - 2,
		left: column === "0" ? 0 : 200,
		right: column === "0" ? 100 : 300,
	});
	const bLookup: AnchorLookup = (column, id) => {
		const n = Number(id);
		return n >= 1 && n <= 6 ? bbox(TOP + (n - 1) * BROW, column) : null;
	};
	const labelled = (id: string, row: string): Ribbon => ({
		id,
		label: id,
		tone: "duplicate",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: [row] },
		],
	});
	const ribbons = Array.from({ length: 12 }, (_, i) => labelled(`u${i}`, String((i % 6) + 1)));
	const bMeasure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
		measureRibbon({
			ribbon,
			columns,
			lookup: bLookup,
			rowHeight: BROW,
			shift,
			...(thickness === undefined ? {} : { thickness }),
			...(plateau === undefined ? {} : { plateau }),
		});
	const natural = ribbons.map((ribbon) => ({ ribbon, shape: bMeasure(ribbon, 0)! }));
	const placed = positionRibbons(natural, bMeasure, BROW, bounds, () => []);

	it("packs slots pairwise disjoint", () => {
		for (let i = 0; i < placed.length; i += 1) {
			for (let j = i + 1; j < placed.length; j += 1) {
				expect(overlaps(placed[i]!.slot, placed[j]!.slot)).toBe(false);
			}
		}
	});

	it("the one fit law shrinks every slot proportionally to fill the band", () => {
		// 12 labeled lanes × 14px = 168px over a 98px band → every slot is 98/12px.
		for (const p of placed) expect(p.slot.bottom - p.slot.top).toBeCloseTo(98 / 12, 4);
	});

	it("the stack fits the REAL rows: nothing above the first row, nothing below the last", () => {
		const tops = placed.map((p) => p.slot.top);
		const bottoms = placed.map((p) => p.slot.bottom);
		expect(Math.min(...tops)).toBeGreaterThanOrEqual(TOP);
		expect(Math.max(...bottoms)).toBeLessThanOrEqual(BOTTOM);
	});

	it("the one fit law shrinks every lane proportionally, none dropped", () => {
		// 12 labeled lanes cannot all keep their 14px thickness inside the band:
		// every lane is shrunk by the same ratio — nothing is displaced off-board.
		expect(placed.length).toBe(ribbons.length);
		for (const p of placed) expect(p.slot.bottom - p.slot.top).toBeGreaterThan(0);
		const total = placed.reduce((sum, p) => sum + (p.slot.bottom - p.slot.top), 0);
		expect(total).toBeLessThanOrEqual(98 + 1e-6);
	});
});

describe("(g) a crowded corridor stays inside the real rows (band never grows)", () => {
	// W1a — the band is the rows' own extent. The one fit law shrinks every
	// slot proportionally. No slot ever leaves [bounds.top, bounds.bottom].
	const BROW = 14;
	const BOTTOM = 148;
	const bounds = { top: 0, bottom: BOTTOM };
	const cbox = (top: number, column: string): Box => ({
		top,
		bottom: top + BROW - 2,
		left: column === "0" ? 0 : 200,
		right: column === "0" ? 100 : 300,
	});
	const cLookup: AnchorLookup = (column, id) => {
		const n = Number(id);
		return n >= 1 && n <= 6 ? cbox(30 + (n - 1) * BROW, column) : null;
	};
	const labelled = (id: string, row: string): Ribbon => ({
		id,
		label: id,
		tone: "duplicate",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: [row] },
		],
	});
	const ribbons = Array.from({ length: 12 }, (_, i) => labelled(`u${i}`, String((i % 6) + 1)));
	const cMeasure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
		measureRibbon({
			ribbon,
			columns,
			lookup: cLookup,
			rowHeight: BROW,
			shift,
			...(thickness === undefined ? {} : { thickness }),
			...(plateau === undefined ? {} : { plateau }),
		});
	const natural = ribbons.map((ribbon) => ({ ribbon, shape: cMeasure(ribbon, 0)! }));
	const placed = positionRibbons(natural, cMeasure, BROW, bounds, () => []);

	it("keeps all twelve lanes, each shrunk proportionally to fit the band", () => {
		expect(placed.length).toBe(ribbons.length);
		for (const p of placed) expect(p.slot.bottom - p.slot.top).toBeGreaterThan(0);
	});

	it("slots are pairwise non-overlapping", () => {
		const ordered = [...placed].sort((a, b) => a.slot.top - b.slot.top);
		for (let i = 1; i < ordered.length; i += 1) {
			expect(ordered[i]!.slot.top).toBeGreaterThanOrEqual(ordered[i - 1]!.slot.bottom - 1e-6);
		}
	});

	it("all slots sit inside the REAL row band — the band never grows", () => {
		for (const p of placed) {
			expect(p.slot.top).toBeGreaterThanOrEqual(bounds.top);
			expect(p.slot.bottom).toBeLessThanOrEqual(bounds.bottom);
		}
	});
});

describe("(i) W1a-contain: 10 labeled lanes over 5 rows (90px band) stay inside the REAL rows", () => {
	// The band is the rows' own extent and NEVER grows. The one fit law shrinks
	// the slots proportionally; nothing paints above the first row or below the
	// last, so no phantom scroll range can exist.
	const BROW = 18;
	const FIRST = 120;
	const ROWS = 5;
	const LAST_ROW_BOTTOM = FIRST + ROWS * BROW - 2;
	const bounds = { top: FIRST, bottom: LAST_ROW_BOTTOM };
	const ibox = (top: number, column: string): Box => ({
		top,
		bottom: top + BROW - 2,
		left: column === "0" ? 0 : 200,
		right: column === "0" ? 100 : 300,
	});
	const iLookup: AnchorLookup = (column, id) => {
		const n = Number(id);
		return n >= 1 && n <= ROWS ? ibox(FIRST + (n - 1) * BROW, column) : null;
	};
	const labelled = (id: string, row: string): Ribbon => ({
		id,
		label: id,
		tone: "duplicate",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: [row] },
		],
	});
	const ribbons = Array.from({ length: 10 }, (_, i) => labelled(`n${i}`, String((i % ROWS) + 1)));
	const iMeasure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
		measureRibbon({
			ribbon,
			columns,
			lookup: iLookup,
			rowHeight: BROW,
			shift,
			...(thickness === undefined ? {} : { thickness }),
			...(plateau === undefined ? {} : { plateau }),
		});
	const natural = ribbons.map((ribbon) => ({ ribbon, shape: iMeasure(ribbon, 0)! }));
	const placed = positionRibbons(natural, iMeasure, BROW, bounds, () => []);

	it("every slot rides inside the real rows", () => {
		for (const p of placed) {
			expect(p.slot.top).toBeGreaterThanOrEqual(FIRST);
			expect(p.slot.bottom).toBeLessThanOrEqual(LAST_ROW_BOTTOM);
		}
	});

	it("the painted extent NEVER exceeds the last row (no phantom scroll range)", () => {
		const extentBottom = Math.max(...placed.map((p) => p.slot.bottom));
		expect(extentBottom).toBeLessThanOrEqual(LAST_ROW_BOTTOM);
		for (const p of placed) expect(p.slot.bottom - p.slot.top).toBeGreaterThan(0);
	});
});

describe("(h) a normal corridor gives every labeled lane its natural thickness (no regression)", () => {
	const ribbons = [lane("a"), lane("b"), lane("c")];
	const natural = ribbons.map((ribbon) => ({ ribbon, shape: measure(ribbon, 0)! }));
	const placed = positionRibbons(natural, measure, ROW, undefined, () => []);

	it("every labeled lane keeps its 16px natural thickness", () => {
		for (const p of placed) expect(p.slot.bottom - p.slot.top).toBeCloseTo(16, 6);
	});
});

describe("(j) blocks of one wall with coinciding ranges divide the wall evenly", () => {
	// Two blocks ("a" and "b") cover the SAME rows 1–3, so their natural centres
	// coincide. THE WALL LAW spreads them down the wall instead of stacking both
	// at one centre: block order is first-row order, bands are equal, the result
	// is symmetric around the wall.
	const wallLookup: AnchorLookup = (column, id) => {
		const n = Number(id);
		return n >= 1 && n <= 3 ? box((n - 1) * ROW, column === "0" ? 0 : 200, column === "0" ? 100 : 300) : null;
	};
	const wallMeasure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
		measureRibbon({
			ribbon,
			columns,
			lookup: wallLookup,
			rowHeight: ROW,
			shift,
			...(thickness === undefined ? {} : { thickness }),
			...(plateau === undefined ? {} : { plateau }),
		});
	const block = (id: string): Ribbon => ({
		id,
		label: id,
		tone: "duplicate",
		ends: [
			{ column: "0", rows: ["1", "2", "3"] },
			{ column: "1", rows: ["1", "2", "3"] },
		],
	});
	const ribbons = [block("a"), block("b")];
	const natural = ribbons.map((ribbon) => ({ ribbon, shape: wallMeasure(ribbon, 0)! }));
	const placed = positionRibbons(natural, wallMeasure, ROW, undefined, () => []);
	const centreOf = (at: number): number => {
		const slot = placed[at]!.slot;
		return (slot.top + slot.bottom) / 2;
	};
	const wallTop = 0;
	const wallBottom = 3 * ROW - 2;

	it("both blocks start from the same natural centre (the case being fixed)", () => {
		expect(natural[0]!.shape.natural.center).toBe(natural[1]!.shape.natural.center);
	});

	it("orders the blocks top-down by first row and splits the wall evenly", () => {
		const a = centreOf(0);
		const b = centreOf(1);
		expect(a).not.toBe(b);
		expect(a).toBeLessThan(b);
		// Equal bands of one wall ⟺ mirrored distance to the wall's two edges.
		expect(Math.abs(Math.abs(a - wallTop) - Math.abs(wallBottom - b))).toBeLessThanOrEqual(2);
	});
});

describe("(k) the packer closes the gap before shrinking and keeps it when the band has room", () => {
	// Five labeled blocks of one wall: the left end sits on row "1" of column
	// "0" and each right end on its own row 1..5 of column "1" at rowHeight 14,
	// so the row span is 0..68 and the band would be span ± max(rowHeight,
	// LABEL_THICKNESS) = −16..84. `bounds` clamps that: [0, 72] gives a 72px
	// band and MUST close the 2px gap (5 × 14 = 70 ≤ 72, 5 × 14 + 4 × 2 = 78 >
	// 72) while keeping every lane at its 14px thickness; [0, 120] leaves the
	// 84px band where 5 × 14 + 4 × 2 = 78 ≤ 84, so the gap survives.
	const BROW = 14;
	const FLOOR_CASE = { top: 0, bottom: 72 };
	const ROOMY_CASE = { top: 0, bottom: 120 };
	const kbox = (top: number, column: string): Box => ({
		top,
		bottom: top + BROW - 2,
		left: column === "0" ? 0 : 200,
		right: column === "0" ? 100 : 300,
	});
	const kLookup: AnchorLookup = (column, id) => {
		if (column === "0") return id === "1" ? kbox(0, "0") : null;
		const n = Number(id);
		return n >= 1 && n <= 5 ? kbox((n - 1) * BROW, "1") : null;
	};
	const wallBlock = (id: string, row: string): Ribbon => ({
		id,
		label: id,
		tone: "duplicate",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: [row] },
		],
	});
	const ribbons = Array.from({ length: 5 }, (_, i) => wallBlock(`k${i}`, String(i + 1)));
	const kMeasure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
		measureRibbon({
			ribbon,
			columns,
			lookup: kLookup,
			rowHeight: BROW,
			shift,
			...(thickness === undefined ? {} : { thickness }),
			...(plateau === undefined ? {} : { plateau }),
		});
	const natural = ribbons.map((ribbon) => ({ ribbon, shape: kMeasure(ribbon, 0)! }));
	const placedIn = (bounds: { top: number; bottom: number }) =>
		positionRibbons(natural, kMeasure, BROW, bounds, () => []);

	it("5 labeled blocks in a 72px band keep their 14px thickness (the gap closes)", () => {
		const placed = placedIn(FLOOR_CASE);
		expect(placed).toHaveLength(ribbons.length);
		for (const p of placed) {
			expect(p.slot.bottom - p.slot.top).toBeCloseTo(14, 6);
			expect(p.slot.top).toBeGreaterThanOrEqual(FLOOR_CASE.top);
			expect(p.slot.bottom).toBeLessThanOrEqual(FLOOR_CASE.bottom);
		}
		for (let i = 0; i < placed.length; i += 1) {
			for (let j = i + 1; j < placed.length; j += 1) {
				expect(overlaps(placed[i]!.slot, placed[j]!.slot)).toBe(false);
			}
		}
	});

	it("with room to spare the gap stays", () => {
		const placed = placedIn(ROOMY_CASE);
		expect(placed).toHaveLength(ribbons.length);
		for (const p of placed) expect(p.slot.bottom - p.slot.top).toBeCloseTo(14, 6);
		const ordered = [...placed].sort((a, b) => a.slot.top - b.slot.top);
		for (let i = 1; i < ordered.length; i += 1) {
			expect(ordered[i]!.slot.top - ordered[i - 1]!.slot.bottom).toBeGreaterThanOrEqual(RIBBON.PackGap);
		}
	});
});
