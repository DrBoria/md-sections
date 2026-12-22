// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { measureRibbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure";
import { sceneOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene";
import { ribbonGroup } from "@md-code/sections/default/data-display/CodeDiff/ribbon/paint";
import type { RibbonContext } from "@md-code/sections/default/data-display/CodeDiff/ribbon/context";
import type { ToneApi } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone";
import type { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/types";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types";

// THE RIBBON IS ONE ENTITY (user's rule): a single unbroken path that covers
// its rows AND the corridor between them. There are no separate "bands", no
// "ends" as independent highlights — the ribbon's own body covers the rows.
// A one-sided member is ONE path: its row + a tongue into the corridor.

const ROW = 18;
const box = (top: number, left: number, right: number): Box => ({ top, bottom: top + ROW - 2, left, right });
const columns: RibbonColumnBox[] = [
	{ id: "0", box: { top: 0, bottom: 1000, left: 0, right: 100 } },
	{ id: "1", box: { top: 0, bottom: 1000, left: 200, right: 300 } },
];
const lookupOf =
	(pos: Record<string, Record<string, number>>): AnchorLookup =>
	(column, id) => {
		const row = pos[column]?.[id];
		return row === undefined ? null : box(row * ROW, column === "0" ? 0 : 200, column === "0" ? 100 : 300);
	};
const chain: Ribbon = {
	id: "c",
	tone: "duplicate",
	ends: [
		{ column: "0", rows: ["1"] },
		{ column: "1", rows: ["1"] },
	],
};
const two = lookupOf({ "0": { "1": 0 }, "1": { "1": 0 } });
const measure = (ribbon: Ribbon, lookup: AnchorLookup, shift = 0) =>
	measureRibbon({ ribbon, columns, lookup, rowHeight: ROW, shift });

const xsOf = (path: string): number[] =>
	path.split(/[MCZL]\s*/).flatMap((piece) => {
		const parts = piece
			.trim()
			.split(/[\s,]+/)
			.map(Number)
			.filter((n) => Number.isFinite(n));
		const out: number[] = [];
		for (let i = 0; i + 1 < parts.length; i += 2) out.push(parts[i] ?? 0);
		return out;
	});
const ysOf = (path: string): number[] =>
	path.split(/[MCZL]\s*/).flatMap((piece) => {
		const parts = piece
			.trim()
			.split(/[\s,]+/)
			.map(Number)
			.filter((n) => Number.isFinite(n));
		const out: number[] = [];
		for (let i = 0; i + 1 < parts.length; i += 2) out.push(parts[i + 1] ?? 0);
		return out;
	});

const color = { fill: "rgba(1,2,3,0.2)", hot: "rgba(1,2,3,0.4)" };
const tone: ToneApi = {
	toneOf: () => "duplicate",
	colorOfKey: () => color,
	fillOf: () => color.fill,
	hotOf: () => color.hot,
};
const cols: Column[] = [
	{ id: "0", rows: [{ id: "1", text: "a" }] },
	{ id: "1", rows: [{ id: "1", text: "a" }] },
];
const ctxOf = (over: Partial<RibbonContext>): RibbonContext => ({
	ribbons: [chain],
	columns: cols,
	columnBoxes: columns,
	lookup: two,
	rowBoxes: [box(0, 0, 100), box(0, 200, 300)],
	rowHeight: ROW,
	tone,
	hotRibbon: null,
	hotBlock: null,
	hotRows: new Set<string>(),
	foldsOf: () => [],
	...over,
});

describe("the ribbon is ONE entity", () => {
	it("has no separate bands — the shape carries only connectors", () => {
		const shape = measure(chain, two);
		expect(shape).not.toBeNull();
		expect("bands" in (shape ?? {})).toBe(false);
	});

	it("its ONE path covers the left row to the outer edge and the right row to the outer edge", () => {
		const shape = measure(chain, two);
		expect(shape?.connectors.length).toBe(1);
		const xs = xsOf(shape?.connectors[0]?.path ?? "");
		expect(Math.min(...xs)).toBe(0); // left column outer edge
		expect(Math.max(...xs)).toBe(300); // right column outer edge
	});

	it("the path is closed and unbroken (single Z)", () => {
		const shape = measure(chain, two);
		const d = shape?.connectors[0]?.path ?? "";
		expect(d.trim().endsWith("Z")).toBe(true);
		expect((d.match(/Z/g) ?? []).length).toBe(1);
		expect((d.match(/M/g) ?? []).length).toBe(1);
	});

	it("a one-sided member is ONE path: row body + corridor + thin inter-line into the opposite column", () => {
		const shape = measure(chain, lookupOf({ "0": { "1": 0 }, "1": {} }));
		expect(shape?.connectors.length).toBe(1);
		const d = shape?.connectors[0]?.path ?? "";
		expect((d.match(/M/g) ?? []).length).toBe(1);
		const xs = xsOf(d);
		expect(Math.min(...xs)).toBe(0); // covers its row from the outer edge
		expect(Math.max(...xs)).toBe(300); // micro-line reaches the opposite column's far edge
		// The continuation inside the opposite column is a 2px hairline BETWEEN rows.
		const ys = ysOf(d);
		const inOpp = xs.map((x, i) => ({ x, y: ys[i] ?? 0 })).filter((p) => p.x > 200);
		const oppYs = inOpp.map((p) => p.y);
		expect(Math.max(...oppYs) - Math.min(...oppYs)).toBeLessThanOrEqual(2);
	});

	it("a slot shift moves the corridor band; the strip stays on its rows", () => {
		const labelled: Ribbon = { ...chain, label: "dup" };
		const natural = measure(labelled, two);
		const shifted = measure(labelled, two, 90);
		const ysN = ysOf(natural?.connectors[0]?.path ?? "");
		const ysS = ysOf(shifted?.connectors[0]?.path ?? "");
		expect(Math.min(...ysN)).toBe(Math.min(...ysS)); // top row edge unchanged
		expect(Math.max(...ysN)).toBe(Math.max(...ysS)); // bottom row edge unchanged
		expect((shifted?.box?.top ?? 0) - (natural?.box?.top ?? 0)).toBeCloseTo(90, 6);
	});

	it("the scene emits no band elements, standing or hot", () => {
		for (const hot of [null, "c"]) {
			const scene = sceneOf(ctxOf({ hotRibbon: hot }));
			expect(scene.hints.length).toBe(0);
		}
	});

	it("the corridor box is the allocated band inside the corridor", () => {
		const labelled: Ribbon = { ...chain, label: "dup" };
		const shape = measure(labelled, two, 40);
		const box = shape?.box;
		expect(box).not.toBeNull();
		if (box) {
			expect(box.left).toBe(100); // corridor left edge
			expect(box.right).toBe(200); // corridor right edge
			expect(box.bottom - box.top).toBeCloseTo(16, 6); // the labelled band thickness
			expect((box.top + box.bottom) / 2).toBeCloseTo(8 + 40, 6); // natural centre + shift
		}
	});

	it("a labelled lane paints only its strip: the label is data, never text", () => {
		const labelled: Ribbon = { ...chain, label: "dup-name" };
		const shape = measureRibbon({ ribbon: labelled, columns, lookup: two, rowHeight: ROW, thickness: 3 });
		expect(shape?.label).toBe("dup-name");
		const group = ribbonGroup({ shape: shape!, fill: "rgb(1, 2, 3)", hot: false });
		expect(group.querySelectorAll("path").length).toBe(1);
		expect(group.querySelectorAll("text").length).toBe(0);
		expect(group.querySelectorAll("title").length).toBe(0);
	});
});
