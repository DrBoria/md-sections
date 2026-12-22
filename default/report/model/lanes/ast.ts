// ── THE AST BOARD ───────────────────────────────────────────────────────────
//
// Five columns: code · tree · reason · tree · code. The tree columns print the
// parser's kind name per node, one line per node, indented by nesting; only a
// node some lane points at, plus its ancestors, is drawn.
//
// ONE RIBBON PER AST OBSERVATION: its code row, its tree node, the reason row
// in the middle, the other tree node and the other code row. A mismatch has one
// side only (a stub). Captions stay out of the corridors: the reason is in the
// middle column and reaches the invisible connections list's `data-label`.

import type { PairRange, ReportPair, ReportPairEnd, ReportPairRow } from "@md-code/sections/default/report/model/types";
import type { PaintedColumn, PaintedMark } from "@md-code/sections/default/report/model/pair/marks";
import { columnOf, withCorridor } from "@md-code/sections/default/report/model/lanes/paint";
import { astEndRowOf, astItemsOf } from "@md-code/sections/default/report/model/lanes/tree";
import type { AstNode } from "@md-code/sections/default/report/model/lanes/tree";
import { reasonOf } from "@md-code/sections/default/report/model/lanes/words";

/** One ribbon of the AST board: one observation lane, its ends and ranges. */
export interface AstLane {
	id: string;
	rule: string;
	tone: string;
	label: string | null;
	ends: ReportPairEnd[];
	marks: readonly PairRange[];
}

/** The corridor of the AST frame: the tree strips are narrow captions, so every
 *  gap of this layout is 70px whatever the reader picked for a source board. */
const AST_CORRIDOR = 70;

/** The px width of one tree strip. The board's own narrow-strip mode (`fit:
 *  "rubber"`) ellipsizes a parser kind name wider than the strip and keeps the
 *  whole name one hover away, so the strip stays NARROW and the room goes to the
 *  code and the reason column — never to the longest name in the payload. */
const TREE_STRIP_PX = 180;

/** The five columns of the AST board: code · tree · reason · tree · code. */
export const astColumnsOf = (
	list: readonly ReportPairRow[],
	pair: ReportPair | null | undefined,
	chosen: ReadonlySet<string>,
	marksAtFor: (column: string) => ((line: string | number | undefined) => readonly PaintedMark[]) | null,
): readonly PaintedColumn[] => {
	// The tree columns are NARROW strips: the code and the reason column take the
	// room (`ratio`), a tree prints what fits and ellipsizes the rest.
	const code = (side: 0 | 1, id: string, mirrored: boolean): PaintedColumn => ({
		...columnOf(list, side, 2, pair, chosen, false, marksAtFor(id)),
		id,
		mirrored,
		ratio: 2,
		scrollX: "code",
		scrollY: "code",
	});
	const tree = (side: 0 | 1, id: string, mirrored: boolean): PaintedColumn => ({
		id,
		mirrored,
		width: TREE_STRIP_PX,
		cap: true,
		fit: "rubber",
		plain: true,
		scrollX: "tree",
		scrollY: "tree",
		items: astItemsOf(pair, side),
	});
	// The middle column: one row per AST observation, text = the reason (§5.0).
	const reason: PaintedColumn = {
		id: "2",
		kind: "items",
		mirrored: false,
		ratio: 1,
		plain: true,
		scrollX: "code",
		scrollY: "code",
		items: (pair?.analysis?.ast?.lanes ?? []).flatMap((lane) => {
			const text = reasonOf(lane.leftName ?? "", lane.rightName ?? "", lane.state, lane.x);
			return text === "" ? [] : [{ id: lane.id, text }];
		}),
	};

	// 0 code · 1 tree · 2 reason · 3 tree · 4 code — the frame states its own corridors.
	return withCorridor(
		[code(0, "0", false), tree(0, "1", false), reason, tree(1, "3", true), code(1, "4", true)],
		AST_CORRIDOR,
	);
};

/** One ribbon per AST observation: its code row, its tree node, the reason row
 *  in the middle, the tree node and the code row on the other side. A mismatch
 *  has one side only (a stub). Labels stay null — the reason lives in the middle
 *  column and reaches the connections list's `data-label`. */
export const astConnectionsOf = (pair: ReportPair | null | undefined): AstLane[] => {
	const reportLanes = pair?.analysis?.ast?.lanes ?? [];
	if (reportLanes.length === 0) return [];
	const lanes: AstLane[] = [];
	for (const lane of reportLanes) {
		const reason = reasonOf(lane.leftName ?? "", lane.rightName ?? "", lane.state, lane.x);
		if (reason === "") continue;
		if (lane.a === undefined && lane.b === undefined) continue;
		const ends: ReportPairEnd[] = [];
		const marks: PairRange[] = [];
		if (lane.a !== undefined) {
			ends.push({ column: "0", items: [String(lane.a.line)] });
			const treeRow = astEndRowOf(pair, 0, lane.a);
			if (treeRow !== null) ends.push({ column: "1", items: [treeRow] });
			if (lane.a.column !== undefined && lane.a.columnEnd !== undefined) {
				const to = lane.a.lineEnd !== undefined && lane.a.lineEnd !== lane.a.line ? Number.MAX_SAFE_INTEGER : lane.a.columnEnd;
				marks.push({ column: "0", line: String(lane.a.line), from: lane.a.column, to });
			}
		}
		ends.push({ column: "2", items: [lane.id] });
		if (lane.b !== undefined) {
			ends.push({ column: "4", items: [String(lane.b.line)] });
			const treeRow = astEndRowOf(pair, 1, lane.b);
			if (treeRow !== null) ends.push({ column: "3", items: [treeRow] });
			if (lane.b.column !== undefined && lane.b.columnEnd !== undefined) {
				const to = lane.b.lineEnd !== undefined && lane.b.lineEnd !== lane.b.line ? Number.MAX_SAFE_INTEGER : lane.b.columnEnd;
				marks.push({ column: "4", line: String(lane.b.line), from: lane.b.column, to });
			}
		}
		const leftMark = marks.find((mark) => mark.column === "0");
		const rightMark = marks.find((mark) => mark.column === "4");
		if (leftMark !== undefined && rightMark !== undefined) {
			leftMark.twin = { column: rightMark.column, line: rightMark.line, from: rightMark.from, to: rightMark.to };
			rightMark.twin = { column: leftMark.column, line: leftMark.line, from: leftMark.from, to: leftMark.to };
		}
		lanes.push({
			id: lane.id,
			rule: lane.rule,
			tone: lane.state === "match" ? "same" : "differs",
			label: null,
			ends,
			marks,
		});
	}

	return lanes;
};
