// ── THE CORRESPONDENCE BOARD ────────────────────────────────────────────────
//
// A util pair is compared by RANGES the findings payload carries: every mode is
// two source columns (the app's util, the canonical's) plus the lanes the payload
// names for that mode. Two modes replace the middle of the board — `ast` puts the
// two trees and the match column between the code, `controlFlow` puts the
// numbered strip of branch steps — and the rest draw the two columns with the
// correspondence lines of `connections`/`structureConnections`.
//
// This is the uu engine: it lives in `./report/pair-lenses` because a report that
// compares components (a snapshot) or entities (a link table) never draws it.

import type { LegacyConnection } from "@md-code/sections/default/data-display/CodeDiff/model/index";
import type { LaneConnection, LaneKey } from "@md-code/sections/default/report/model/lanes/correspondence";
import { correspondencesOf } from "@md-code/sections/default/report/model/lanes/correspondence";
import type { FlowInk, FlowView } from "@md-code/sections/default/report/model/lanes/flow";
import { flowOf } from "@md-code/sections/default/report/model/lanes/flow";
import { astColumnsOf, astConnectionsOf } from "@md-code/sections/default/report/model/lanes/ast";
import type { PaintedColumn, PaintedMark } from "@md-code/sections/default/report/model/pair/marks";
import { columnOf } from "@md-code/sections/default/report/model/lanes/paint";
import { withCorridor } from "@md-code/sections/default/report/model/lanes/paint";
import type { ReportPair, ReportPairRow } from "@md-code/sections/default/report/model/types";
import type { ReasonItem } from "@md-code/sections/default/report/model/lanes/correspondence";
import type { LaneLike, PairBoardView, PairLanesContext } from "@md-code/sections/default/report/PairBrowser/view";
import { legacyConnections } from "@md-code/sections/default/report/PairBrowser/view";

const LANE_KEY: Readonly<Record<string, LaneKey>> = {
	structure: "structureConnections",
	controlFlow: "controlFlowConnections",
};

/** The documented category id is `control-flow`; the lens engine's own mode
 *  key is `controlFlow`. Accept the documented id (and the old camelCase key of
 *  older documents) in ONE place, so no product routes modes for the engine. */
const canonicalModeOf = (mode: string): string => (mode === "control-flow" ? "controlFlow" : mode);

/** The widest corridor a board of correspondence lenses gives the reader's pick:
 *  the numbered strip in the middle is a caption, and two full-width corridors
 *  around it would leave the code no room. */
const FLOW_CORRIDOR_MAX = 110;

/** A pair's rows, flattened: a nested row's inner lines are the real ones. */
const flattenRows = (pair: ReportPair | undefined): readonly ReportPairRow[] => {
	const flat: ReportPairRow[] = [];
	for (const row of pair?.rows ?? []) {
		if (row.type === "fold") continue;
		if (row.rows) {
			for (const inner of row.rows) flat.push(inner);
			continue;
		}
		flat.push(row);
	}

	return flat;
};

/** The board of a pair compared by correspondence ranges, for one mode. */
export const lanesOf = (pair: ReportPair, mode: string, { gutter, ink }: PairLanesContext): PairBoardView => {
	const lensMode = canonicalModeOf(mode);
	const laneKey = LANE_KEY[lensMode] ?? "connections";
	const { connections, chosen, reasonItems } = correspondencesOf(pair, laneKey);
	const rows = flattenRows(pair);
	const meta = pair.columns ?? [];
	const ast = lensMode === "ast" ? pair.analysis?.ast : null;
	const paintNames = lensMode === "signature";

	// The payload's own ranges for this tab: the construct each lane is about,
	// keyed by column and line, so a row paints exactly what the engine pointed at.
	// Every mode — the signature included — paints those ranges: the place of the
	// observation IS the word the match went by (`searchTools`, `if`, `includes`),
	// never a word looked up in the line.
	const laneMarks = new Map<string, PaintedMark[]>();
	const lanesOfAst: readonly LaneLike[] | null = ast ? astConnectionsOf(pair) : null;
	for (const conn of lanesOfAst ?? connections) {
		for (const mark of conn.marks ?? []) {
			const key = `${mark.column}\u0000${String(mark.line)}`;
			laneMarks.set(key, [...(laneMarks.get(key) ?? []), { from: mark.from, to: mark.to }]);
		}
	}
	const flow: FlowView | null = lensMode === "controlFlow" && !ast ? flowOf(pair, chosen, ink as FlowInk) : null;
	// A pair without numbered steps has no control-flow strip; the mode then draws
	// its own correspondence lanes (the same two-column board as the other modes).
	const flowColumn: PaintedColumn | null = flow?.column ?? null;
	const marksAtFor = (column: string): ((line: string | number | undefined) => readonly PaintedMark[]) | null =>
		flow !== null && flowColumn !== null
			? flow.marksAt(column)
			: (line) => laneMarks.get(`${column}\u0000${String(line)}`) ?? [];
	// A number belongs ABOVE the row it counts; the payload positions it, the board
	// draws it. A tree and a signature count nothing.
	const notesAtFor = (
		column: string,
	): ((id: string) => readonly { from: number; text: string; title?: string }[]) | null =>
		lensMode === "signature" || lensMode === "ast" ? null : (id) => pair.notes?.[mode]?.[column]?.[String(id)] ?? [];

	const source = meta.map((_, index) =>
		columnOf(rows, index, meta.length, pair, chosen, paintNames, marksAtFor(String(index)), notesAtFor(String(index))),
	);
	const linked = source.map((column) => ({ ...column, scrollX: "source", scrollY: "source" }));
	// A BOARD STATES ITS OWN FRAME: the AST builder frames its five columns itself,
	// and every other layout gets one corridor per GAP — N columns → N−1 corridors.
	const reasonColumn: PaintedColumn | null =
		reasonItems.length === 0
			? null
			: {
				id: "2",
				kind: "items",
				mirrored: false,
				plain: true,
				ratio: 1,
				scrollX: "code",
				scrollY: "code",
				items: reasonItems.map((entry: ReasonItem) => ({ id: entry.id, text: entry.text })),
			};
	const columns: readonly PaintedColumn[] = ast
		? astColumnsOf(rows, pair, chosen, marksAtFor)
		: flowColumn === null
			? reasonColumn === null
				? withCorridor(linked, gutter)
				: withCorridor(
						[{ ...linked[0], ratio: 2 }, reasonColumn, { ...linked[1], ratio: 2 }],
						Math.min(gutter, FLOW_CORRIDOR_MAX),
					)
			: withCorridor(
					[{ ...linked[0], ratio: 2 }, flowColumn, { ...linked[1], ratio: 2 }],
					Math.min(gutter, FLOW_CORRIDOR_MAX),
				);
	const withoutMiddle = (conn: LaneConnection): LaneConnection => ({
		...conn,
		ends: conn.ends.filter((end) => end.column !== "2"),
	});
	const lanes: readonly LaneLike[] | readonly LaneConnection[] =
		lanesOfAst !== null
			? lanesOfAst
			: flow === null || flowColumn === null
				? connections
				: [...flow.connections, ...connections.filter((conn: LaneConnection) => conn.tone === "differs").map(withoutMiddle)];
	return {
		columns,
		connections: legacyConnections(lanes as readonly LaneLike[]) as readonly LegacyConnection[],
	};
};
