// ── THE SNAPSHOT ENGINE ─────────────────────────────────────────────────────
//
// The five-column board a pair draws from its snapshots: code · html snapshot ·
// match · html snapshot · code. The snapshot columns are the rendered tree each
// side builds (`pair.snapshots`); the match column states what two rows share;
// the code columns mark the span the codec reported for every element — the
// board never searches a line for a name. A pair without snapshots returns null
// and the caller falls back to the two-column link board.
//
// Importing `@md-code/sections/report` alone leaves every byte in
// `model/pair/snapshot/` out of the bundle.

import type { PairEngine } from "@md-code/sections/default/report/PairBrowser/view";
import { legacyConnections } from "@md-code/sections/default/report/PairBrowser/view";
import { buildSnapshotBoard } from "@md-code/sections/default/report/model/pair/snapshot/board";
import type { SnapshotSignal } from "@md-code/sections/default/report/model/pair/snapshot/match";

export type { SnapshotDeps } from "@md-code/sections/default/report/model/pair/snapshot/board";
export { buildSnapshotBoard } from "@md-code/sections/default/report/model/pair/snapshot/board";
// The engine's own rules, so a report can test the board it gets: the row
// similarity a signal scores with, and the LCS match that laid the rows out.
export { matchRows, rowSim } from "@md-code/sections/default/report/model/pair/snapshot/match";

/** The snapshot lanes: five columns, the middle one a match. Each column states its
 *  own facts — `plain` for the three middle ones, the 70px corridor after the first
 *  four — so the section never decides anything about this board by its mode. */
export const snapshotLanes: PairEngine["lanes"] = (pair, mode, context) => {
	const snapshot = buildSnapshotBoard(pair, mode as SnapshotSignal, context.deps);
	if (snapshot === null) return null;

	return { columns: snapshot.columns, connections: legacyConnections(snapshot.connections) };
};
