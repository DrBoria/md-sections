// ── THE FACTS OF ONE MODE ───────────────────────────────────────────────────
//
// This file is the ADAPTER between the pair model and the code-diff board: it
// asks the report's engine for one mode's facts, already arranged into columns
// and ribbons, and states the geometry the board does not derive from them
// itself. The board decides how a band, a corridor, a join and a number plate
// look; the zone theme decides every colour, and nothing here names one.
//
// A mode is a KEY, not a sentence: the report names its modes and the engine
// answers for them. The three answers this contract knows are the ones the
// reports actually draw — a five-column snapshot board, a two-column board of a
// link table, and a board of correspondence lanes. A report brings the one its
// domain has and never downloads the others.

import type {
	LegacyColumn,
	LegacyConnection,
} from "@md-code/sections/default/data-display/CodeDiff/model/index";
import type { FlowInk } from "@md-code/sections/default/report/model/lanes/flow";
import type { SnapshotDeps } from "@md-code/sections/default/report/model/pair/snapshot/board";
import type { ReportPair } from "@md-code/sections/default/report/model/types";

/** Everything the board needs for one pair and one mode, already arranged: each
 *  column states its own `plain` flag and its own `corridor` width. */
export interface PairBoardView {
	readonly columns: readonly LegacyColumn[];
	readonly connections: readonly LegacyConnection[];
	/** Which columns scroll together; a missing group means the default. */
	readonly sync?: readonly { readonly columns: readonly string[]; readonly axis: "x" | "y" | "xy" }[];
}

/** What a lanes engine needs to know about the board it draws into. */
export interface PairLanesContext {
	/** The corridor width the reader picked. */
	readonly gutter: number;
	/** The two inks of the control-flow strip, read from the zone theme by the board. */
	readonly ink: FlowInk;
	/** The matcher rules a snapshot board cannot own (CSS comparison, similarity). */
	readonly deps?: SnapshotDeps;
}

/**
 * The ONE entry of a pair engine: every mode of every domain, arranged by the
 * report. It returns the whole board — the columns (of any number, each carrying
 * its own scroll keys, its own `plain` flag and its own corridor width) — or
 * `null` when the mode has no board.
 */
export interface PairEngine {
	lanes?: (pair: ReportPair, mode: string, context: PairLanesContext) => PairBoardView | null;
}

/** One connection, in the shape the board's legacy adapter reads. */
export interface LaneLike {
	readonly id?: string;
	readonly tone?: string;
	readonly label?: string | null;
	readonly leftName?: string;
	readonly rightName?: string;
	readonly x?: number;
	readonly ends?: readonly {
		column: string;
		items: readonly (string | number)[];
		gap?: { after?: string | number; before?: string | number };
	}[];
	readonly marks?: readonly {
		column: string | number;
		line: string | number;
		from: number;
		to: number;
		ink?: string;
		twin?: { column: string | number; line: string | number; from: number; to: number };
	}[];
}

/** The engine's lanes, in the shape the board's legacy adapter reads. */
export const legacyConnections = (lanes: readonly LaneLike[]): LegacyConnection[] =>
	lanes.map((lane) => ({
		id: lane.id ?? "",
		...(lane.tone === undefined ? {} : { tone: lane.tone }),
		...(lane.label == null ? {} : { label: lane.label }),
		...(lane.leftName === undefined ? {} : { leftName: lane.leftName }),
		...(lane.rightName === undefined ? {} : { rightName: lane.rightName }),
		...(lane.x === undefined ? {} : { x: lane.x }),
		ends: (lane.ends ?? []).map((end) => ({
			column: end.column,
			items: end.items.map(String),
			...(end.gap === undefined ? {} : { gap: end.gap }),
		})),
		marks: (lane.marks ?? []).map((mark) => ({
			column: String(mark.column),
			line: String(mark.line),
			from: mark.from,
			to: mark.to,
			...(mark.ink === undefined ? {} : { ink: mark.ink }),
			...(mark.twin === undefined
				? {}
				: {
						duplicate: {
							column: String(mark.twin.column),
							line: String(mark.twin.line),
							from: mark.twin.from,
							to: mark.twin.to,
						},
					}),
		})),
	}));

/**
 * One pair, one mode, arranged for the board. `null` when nothing draws it: a
 * report asks for a mode only when its data carries one, and an engine answers
 * only for the boards its domain has.
 */
export const viewOf = (
	pair: ReportPair | null | undefined,
	mode: string,
	gutter: number,
	ink: FlowInk,
	engine?: PairEngine,
	deps?: SnapshotDeps,
): PairBoardView | null => {
	if (!pair) return null;

	// ONE WAY: the engine arranges the whole board. Which columns are plain and how
	// wide each corridor is are the columns' own facts, never a rule about the mode.
	return (
		engine?.lanes?.(pair, mode, { gutter, ink, ...(deps === undefined ? {} : { deps }) }) ?? null
	);
};
