// ── THE LANES OF A SNAPSHOT BOARD ──────────────────────────────────────────
//
// Structure and Accessibility are FIVE-column screens, exactly like the utils AST
// tab:
//
//   0 code · 1 snapshot · 2 match · 3 snapshot · 4 code
//
// Columns 1 and 3 are NOT the source: they are what the framework BUILDS from the
// component — the expanded HTML tree (Structure) or only what a screen reader
// announces (Accessibility). A `Button` becomes `button + span + icon` there, and
// the reader sees which node is the duplicate. The middle column lists what the
// two snapshots share.
//
// This module builds ONE LANE PER MATCHED NODE — its five ends and the code
// marks (the span the codec reported for the element in each code column); the
// board module arranges the columns.

import type { LineRow } from "@md-code/sections/default/data-display/CodeDiff/model/index";
import type { PairRange, ReportPairEnd } from "@md-code/sections/default/report/model/types";
import { sameTag } from "@md-code/sections/default/report/model/pair/snapshot/match";
import { reasonOf } from "@md-code/sections/default/report/model/lanes/words";
import type { matchRows, SnapshotSignal } from "@md-code/sections/default/report/model/pair/snapshot/match";
import { codeMark, pushMark, twinsOf } from "@md-code/sections/default/report/model/pair/snapshot/rows";
import type { MarksByLine } from "@md-code/sections/default/report/model/pair/snapshot/rows";

/** A range on a painted row: the pair range, on a row of a snapshot board. */
export type SnapshotMark = PairRange;

/** One ribbon of a snapshot board: the matched node and every place it appears. */
export interface SnapshotLane {
	id: string;
	tone: string;
	label: string | null;
	ends: ReportPairEnd[];
	marks: readonly SnapshotMark[];
}

/** The word a matched pair is compared ON: the element role, else its tag. */
export const labelOf = (left: { tag?: string | null; role?: string | null; name?: string | null }, signal: SnapshotSignal): string =>
	signal === "a11y" ? left.role || left.name || left.tag || "" : left.tag || "";

/**
 * The middle column's text: the reason — the two labels compared and, when the
 * pair is a closeness match, the share (`div↔div`, `article→div·70%`).
 */
export const matchTextOf = (
	pair: { sim: number; left: { tag?: string | null; role?: string | null; name?: string | null }; right: { tag?: string | null; role?: string | null; name?: string | null } },
	signal: SnapshotSignal,
): string => {
	const leftLabel = labelOf(pair.left, signal);
	const rightLabel = labelOf(pair.right, signal);
	const exact = signal === "a11y" ? pair.sim >= 1 : sameTag(pair.left.tag ?? undefined, pair.right.tag ?? undefined);

	return reasonOf(leftLabel, rightLabel, "match", exact ? 1 : pair.sim);
};

/**
 * ONE LANE PER MATCHED NODE — all five columns in the same lane:
 *   code line ← snapshot row ← match row ← snapshot row ← code line
 * The marks underline the tag / component in both code columns and the node in
 * both snapshot columns, so pointing at any of them lights the whole duplicate.
 */
export const connectionsOf = (
	pairs: ReturnType<typeof matchRows>,
	rows: readonly LineRow[],
): { connections: SnapshotLane[]; marksByLine: MarksByLine } => {
	const connections: SnapshotLane[] = [];
	const marksByLine: MarksByLine = new Map();

	pairs.forEach((pair, index) => {
		const ends: ReportPairEnd[] = [];
		const marks: SnapshotMark[] = [];
		const leftCode = codeMark(rows, 0, pair.left);
		const rightCode = codeMark(rows, 1, pair.right);
		if (leftCode) {
			ends.push({ column: "0", items: [leftCode.line] });
			marks.push({ column: "0", ...leftCode });
			pushMark(marksByLine, "0", leftCode);
		}
		ends.push({ column: "1", items: [pair.left.id] });
		ends.push({ column: "2", items: [`m${index}`] });
		ends.push({ column: "3", items: [pair.right.id] });
		if (rightCode) {
			ends.push({ column: "4", items: [rightCode.line] });
			marks.push({ column: "4", ...rightCode });
			pushMark(marksByLine, "4", rightCode);
		}
		// Only the code columns carry word marks: the snapshot and reason texts
		// are generated, and the report never searches them for a word.
		twinsOf(marks, "0", "4");
		connections.push({ id: `snap:${index}`, tone: "same", label: null, ends, marks });
	});

	return { connections, marksByLine };
};
