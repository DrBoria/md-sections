// The findings table's order dial and its page size, plus the one sort that
// applies them. The screen owns the drawer state; the ordering is data.

import type { ReportFinding } from "./types";

/**
 * The order a reader can put the table in — the sort key the screen switches on
 * first, then its human caption. The best score goes first, so
 * `score-desc` is the default.
 */
export const SORTS = [
	["score-desc", "score ↓"],
	["score-asc", "score ↑"],
	["name", "local name A→Z"],
	["path", "path A→Z"],
	["kind", "kind"],
] as const;

/** One page of the table at a time — a 3 000-row render is a frozen tab. */
export const PAGE_SIZE = 100;

/** The score a row prints: a group's own number is its weakest link. */
export const scoreOfRow = (finding: ReportFinding): number => finding.clusterScore ?? finding.score ?? 0;

const byScore = (a: ReportFinding, b: ReportFinding): number => scoreOfRow(b) - scoreOfRow(a);

/** Order a filtered list by one of `SORTS`; unknown keys fall back to the default. */
export const sortFindings = (rows: readonly ReportFinding[], sort: string): ReportFinding[] => {
	const sorted = [...rows];
	if (sort === "score-asc") sorted.sort((a, b) => byScore(b, a));
	else if (sort === "name")
		sorted.sort((a, b) => String(a.left?.name ?? "").localeCompare(String(b.left?.name ?? "")));
	else if (sort === "path")
		sorted.sort((a, b) => String(a.left?.path ?? "").localeCompare(String(b.left?.path ?? "")) || byScore(a, b));
	else if (sort === "kind") sorted.sort((a, b) => String(a.kind).localeCompare(String(b.kind)) || byScore(a, b));
	else sorted.sort(byScore);

	return sorted;
};
