import { describe, it, expect } from "vitest";
import { buildGraph } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import { openScale, startOf } from "@md-code/sections/default/data-display/ConnectionsGraph/board/open-view";
import { PAD } from "@md-code/sections/default/data-display/ConnectionsGraph/board/Drawing";
import type { GraphEdge, GraphNode } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// Where the canvas opens, on a real drawing: the drawing's own size (100%) and the
// whole content visible, centred in both axes. Only a drawing wider than the canvas
// is fitted by width — a shrunk drawing in a corner is what a reader takes for a
// broken drawing.

// The canvas pane the section is placed in.
const canvas = { w: 902, h: 740 };

// The graph rectangle that fills the canvas at its aspect ratio (see `fitOf`): the
// drawing keeps the pane's aspect, so its width is the wider of the two sides.
const fitOf = (fullW: number, fullH: number): { w: number; h: number } => {
	const ratio = canvas.h / canvas.w;
	const w = Math.max(fullW, fullH / ratio);
	return { w, h: w * ratio };
};

// The board's `zp.scale`: the pixels one graph unit takes on the screen.
const shown = (s: number, fitW: number): number => (s * canvas.w) / fitW;

const opening = (
	graph: ReturnType<typeof buildGraph>,
): { s: number; x: number; y: number; fullW: number; fullH: number; fitW: number; fitH: number } => {
	const fullW = graph.width + PAD.x * 2;
	const fullH = graph.height + PAD.y * 2;
	const fit = fitOf(fullW, fullH);
	const s = openScale({ box: canvas, fit, fullW });
	return { ...startOf({ s, fit, fullW, fullH }), fullW, fullH, fitW: fit.w, fitH: fit.h };
};

const node = (id: string, column: number): GraphNode => ({ id, label: id, column });
const edge = (from: string, to: string): GraphEdge => ({ from, to, kind: "import" });

// Two columns, five boxes: the smallest drawing the report opens.
const small = (): ReturnType<typeof buildGraph> =>
	buildGraph(
		[node("centre", 1), ..."abcd".split("").map((id) => node(id, 2))],
		"abcd".split("").map((id) => edge("centre", id)),
	);

// Six columns in a chain: wider than any canvas.
const wide = (): ReturnType<typeof buildGraph> => {
	const ids = "abcdef".split("");
	return buildGraph(
		ids.map((id, i) => node(id, i)),
		ids.slice(1).map((id, i) => edge(ids[i] as string, id)),
	);
};

describe("where the canvas opens", () => {
	it("opens a small drawing at 100%, not shrunk to fit the pane", () => {
		const view = opening(small());
		expect(shown(view.s, view.fitW)).toBeCloseTo(1);
	});

	it("centres the small drawing in both axes", () => {
		const view = opening(small());
		const viewW = view.fitW / view.s;
		const viewH = view.fitH / view.s;
		// The strips left and right of the content are the same, and so are the top and bottom.
		expect(view.x + viewW).toBeCloseTo(view.fullW - view.x);
		expect(view.y + viewH).toBeCloseTo(view.fullH - view.y);
		expect(view.x).toBeLessThan(0);
		expect(view.y).toBeLessThan(0);
	});

	it("fits a drawing wider than the canvas by its width, from the left edge", () => {
		const view = opening(wide());
		expect(view.fullW).toBeGreaterThan(canvas.w);
		expect(shown(view.s, view.fitW)).toBeCloseTo(canvas.w / view.fullW);
		expect(view.x).toBe(0);
	});
});
