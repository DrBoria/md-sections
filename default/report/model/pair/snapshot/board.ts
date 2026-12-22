// ── THE SNAPSHOT BOARDS ────────────────────────────────────────────────────
//
// Structure and Accessibility are FIVE-column screens, exactly like the utils AST
// tab:
//
//   0 code · 1 snapshot · 2 match · 3 snapshot · 4 code
//
// Columns 1 and 3 are NOT the source: they are what the framework BUILDS from the
// component — the expanded HTML tree (Structure) or only what a screen reader
// announces (Accessibility). The middle column lists what the two snapshots
// share. The styles board (its own module) fills the same frame with resolved CSS
// declarations.
//
// The model states facts (the snapshot rows, each pointing at the code line that
// produced it); this module arranges them into columns, and the lanes module
// turns the matched nodes into the connections between them. The board draws every
// ribbon, band and mark — no geometry is computed here.

import type { LineRow } from "@md-code/sections/default/data-display/CodeDiff/model/index";
import type { PaintedColumn } from "@md-code/sections/default/report/model/pair/marks";
import type { ReportPair } from "@md-code/sections/default/report/model/types";
import { matchRows } from "@md-code/sections/default/report/model/pair/snapshot/match";
import type { SnapshotSignal } from "@md-code/sections/default/report/model/pair/snapshot/match";
import { connectionsOf, labelOf, matchTextOf } from "@md-code/sections/default/report/model/pair/snapshot/lanes";
import type { SnapshotLane } from "@md-code/sections/default/report/model/pair/snapshot/lanes";
import {
	codeColumnOf,
	codeRowsOf,
	matchColumnOf,
	snapshotColumnOf,
} from "@md-code/sections/default/report/model/pair/snapshot/rows";
import type { MarksByLine } from "@md-code/sections/default/report/model/pair/snapshot/rows";
import { buildStylesBoard } from "@md-code/sections/default/report/model/pair/snapshot/styles";
import type { CssComparison } from "@md-code/sections/default/report/model/pair/snapshot/styles";

export type { CssComparison, CssComparisonRow } from "@md-code/sections/default/report/model/pair/snapshot/styles";

/** Everything the board needs for one pair and one snapshot signal. */
export interface SnapshotBoard {
	readonly rows: readonly LineRow[];
	readonly connections: readonly SnapshotLane[];
	readonly blocks: readonly never[];
	readonly columns: readonly PaintedColumn[];
}

/**
 * What the styles board cannot own itself: the engine's CSS comparison (which
 * properties matter for an element role) and the string similarity it scores a
 * value pair with. Both are matcher rules, so the app hands its own in.
 */
export interface SnapshotDeps {
	readonly compareCss: (
		leftTag: string | undefined,
		leftCss: unknown,
		rightTag: string | undefined,
		rightCss: unknown,
	) => CssComparison;
	readonly similarity: (a: string, b: string) => number;
}

/** A column of the five-column snapshot frame: `plain` when it is not the source,
 *  and the frame's corridor after every column but the last. */
const framed = (column: PaintedColumn, plain: false | true, corridor?: number): PaintedColumn => ({
	...column,
	plain,
	...(corridor === undefined ? {} : { corridor }),
});

/** The five columns of a board whose decision compared nothing: the middle says so. */
const notComparedColumns = (
	rows: readonly LineRow[],
	paths: readonly { readonly path?: string }[],
	marksByLine: MarksByLine,
): readonly PaintedColumn[] => [
	framed(codeColumnOf(rows, 0, "0", paths[0]?.path, marksByLine), false, 70),
	framed(matchColumnOf([], "1", false, "tree", "tree"), true, 70),
	framed(matchColumnOf([{ id: "not-compared", text: "not compared" }], "2"), true, 70),
	framed(matchColumnOf([], "3", true, "tree", "tree"), true, 70),
	framed(codeColumnOf(rows, 1, "4", paths[1]?.path, marksByLine), false),
];

/**
 * Build the five-column snapshot board for one pair and one signal (structure,
 * accessibility or styles). Returns null when the snapshots are unavailable, so
 * the caller falls back to the two-column board.
 *
 * Accessibility shows ONLY duplicated rows: a reader row with no counterpart is
 * dropped from both snapshot columns, so the screen shows what is shared, not
 * everything each side announces.
 */
export const buildSnapshotBoard = (
	pair: ReportPair | null | undefined,
	signal: SnapshotSignal,
	deps?: SnapshotDeps,
): SnapshotBoard | null => {
	const leftSnap = pair?.snapshots?.left;
	const rightSnap = pair?.snapshots?.right;
	if (!pair || !leftSnap || !rightSnap) return null;
	// A signal that is not a snapshot of the built DOM has no five-column board: the
	// pair draws its two source columns instead.
	if (signal !== "structure" && signal !== "a11y" && signal !== "styles") return null;

	const rows = codeRowsOf(pair);
	const paths = pair.columns ?? [];

	if (signal === "styles") {
		const leftHasCss = (leftSnap.html ?? []).some((row) => Object.keys(row.css ?? {}).length > 0);
		const rightHasCss = (rightSnap.html ?? []).some((row) => Object.keys(row.css ?? {}).length > 0);
		if (!leftHasCss && !rightHasCss) {
			return { rows, connections: [], blocks: [], columns: notComparedColumns(rows, paths, new Map()) };
		}
		return deps ? buildStylesBoard(pair, deps.compareCss, deps.similarity) : null;
	}

	const leftRows = signal === "a11y" ? leftSnap.reader : leftSnap.html;
	const rightRows = signal === "a11y" ? rightSnap.reader : rightSnap.html;
	if (!leftRows || !rightRows) return null;

	const pairs = matchRows(leftRows, rightRows, signal);
	// ONLY DUPLICATES are shown: a row with no counterpart is dropped from both
	// snapshot columns, so the screen shows what is shared, not everything.
	const shownLeft = pairs.map((pair_) => pair_.left);
	const shownRight = pairs.map((pair_) => pair_.right);
	const { connections, marksByLine } = connectionsOf(pairs, rows);
	// Every matched node heads its own row (emphasised); no subtree block — a hover
	// lights ITS OWN lane only, never the whole subtree.
	const leftParents = new Set(shownLeft.map((row) => row.id));
	const rightParents = new Set(shownRight.map((row) => row.id));
	const midParents = new Set(pairs.map((_, index) => `m${index}`));

	return {
		rows,
		connections,
		blocks: [],
		columns: [
			framed(codeColumnOf(rows, 0, "0", paths[0]?.path, marksByLine), false, 70),
			framed(snapshotColumnOf(shownLeft, "1", false, leftParents), true, 70),
			framed(
				matchColumnOf(
					pairs.map((pair_, index) => ({
						id: `m${index}`,
						text: matchTextOf(pair_, signal),
						line: pair_.left.line,
						blockParent: midParents.has(`m${index}`),
						label: labelOf(pair_.left, signal),
					})),
				),
				true,
				70,
			),
			framed(snapshotColumnOf(shownRight, "3", true, rightParents), true, 70),
			framed(codeColumnOf(rows, 1, "4", paths[1]?.path, marksByLine), false),
		],
	};
};