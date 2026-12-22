// ── THE STYLES BOARD ───────────────────────────────────────────────────────
//
// Five columns like Structure, but the middle columns are the RESOLVED CSS
// DECLARATIONS of each matched node — one row per property that matters for its
// element role (`display: flex`, `cursor: pointer`). The center says, per
// property, whether the two sides agree: a button and a button is fine, but is
// the color the same? The COMPARISON is the engine's (which properties matter for
// an element role is a matcher rule), so the comparator is INJECTED.

import type { PaintedColumn } from "@md-code/sections/default/report/model/pair/marks";
import type { ReportPair, ReportPairEnd } from "@md-code/sections/default/report/model/types";
import {
	codeColumnOf,
	codeMark,
	codeRowsOf,
	matchColumnOf,
	pushMark,
} from "@md-code/sections/default/report/model/pair/snapshot/rows";
import type { MarksByLine } from "@md-code/sections/default/report/model/pair/snapshot/rows";
import { matchRows } from "@md-code/sections/default/report/model/pair/snapshot/match";
import { reasonOf } from "@md-code/sections/default/report/model/lanes/words";
import type { SnapshotBoard } from "@md-code/sections/default/report/model/pair/snapshot/board";
import type { SnapshotLane, SnapshotMark } from "@md-code/sections/default/report/model/pair/snapshot/lanes";

/** One resolved property, as the engine compared it. */
export interface CssComparisonRow {
	prop: string;
	left: string | null;
	right: string | null;
	same: boolean;
}

/** What the engine says about two matched elements' styles. */
export interface CssComparison {
	rows: readonly CssComparisonRow[];
	same: number;
	total: number;
	score: number;
}

/** One row of a painted comparison column, before it becomes a column. */
export interface PaintedSnapshotRow {
	id: string;
	text: string;
	line?: string | null;
	indent?: number;
	blockParent?: boolean;
	label?: string | null;
}

const valueText = (prop: string, value: string | null): string => (value === null ? `${prop}: —` : `${prop}: ${value}`);

/** The five-column styles board for one pair; `compareCss` is the engine's own. */
export const buildStylesBoard = (
	pair: ReportPair | null | undefined,
	compareCss: (leftTag: string | undefined, leftCss: unknown, rightTag: string | undefined, rightCss: unknown) => CssComparison,
	_similarity: (a: string, b: string) => number,
): SnapshotBoard | null => {
	const leftRows = pair?.snapshots?.left?.html;
	const rightRows = pair?.snapshots?.right?.html;
	if (!pair || !leftRows || !rightRows) return null;

	const rows = codeRowsOf(pair);
	const paths = pair.columns ?? [];
	const pairs = matchRows(leftRows, rightRows, "structure");
	const styleLeft: PaintedSnapshotRow[] = [];
	const styleRight: PaintedSnapshotRow[] = [];
	const matchItems: PaintedSnapshotRow[] = [];
	const connections: SnapshotLane[] = [];
	const marksByLine: MarksByLine = new Map();

	pairs.forEach((nodePair, index) => {
		const cmp = compareCss(nodePair.left.tag, nodePair.left.css, nodePair.right.tag, nodePair.right.css);
		const nodeLabel = nodePair.left.tag ?? "";
		const rightLabel = nodePair.right.tag ?? "";

		const leftHeader = `sh${index}l`;
		const rightHeader = `sh${index}r`;
		const leftText = cmp.total === 0 ? `${nodeLabel} · no styles` : nodeLabel;
		const rightText = cmp.total === 0 ? `${rightLabel} · no styles` : rightLabel;
		const midText =
			cmp.total === 0
				? reasonOf(nodeLabel, rightLabel, "match", 1)
				: reasonOf(nodeLabel, rightLabel, "match", cmp.same === cmp.total ? 1 : cmp.score);
		const nodeDepth = nodePair.left.depth ?? 0;
		const at = { line: nodePair.left.line, indent: nodeDepth, blockParent: true };
		styleLeft.push({ id: leftHeader, text: leftText, ...at, label: nodeLabel });
		styleRight.push({ id: rightHeader, text: rightText, ...at, line: nodePair.right.line, label: rightLabel });
		matchItems.push({ id: `sm${index}`, text: midText, ...at, label: nodeLabel });

		const ends = [
			{ column: "1", items: [leftHeader] },
			{ column: "2", items: [`sm${index}`] },
			{ column: "3", items: [rightHeader] },
		];
		const marks: SnapshotMark[] = [];

		const leftCode = codeMark(rows, 0, nodePair.left);
		const rightCode = codeMark(rows, 1, nodePair.right);

		cmp.rows.forEach((row, position) => {
			const leftId = `sp${index}l${position}`;
			const rightId = `sp${index}r${position}`;
			const midId = `spm${index}p${position}`;
			const shared = row.left !== null && row.right !== null;
			const leftLine = valueText(row.prop, row.left);
			const rightLine = valueText(row.prop, row.right);
			const midLine = reasonOf(row.left ?? "", row.right ?? "", row.same ? "match" : "mismatch");
			const sub = { line: nodePair.left.line, indent: nodeDepth + 1, label: row.prop };
			styleLeft.push({ id: leftId, text: leftLine, ...sub });
			styleRight.push({ id: rightId, text: rightLine, ...sub, line: nodePair.right.line });
			matchItems.push({ id: midId, text: midLine, ...sub });
			const propEnds: ReportPairEnd[] = [
				{ column: "1", items: [leftId] },
				{ column: "2", items: [midId] },
				{ column: "3", items: [rightId] },
			];
			if (!shared) {
				if (leftCode) propEnds.unshift({ column: "0", items: [], gap: { after: leftCode.line } });
				if (rightCode) propEnds.push({ column: "4", items: [], gap: { after: rightCode.line } });
			}
			connections.push({
				id: `style:${index}:p${position}`,
				tone: shared ? "same" : "differs",
				label: null,
				ends: propEnds,
				marks: [],
			});
		});

		if (leftCode) {
			ends.unshift({ column: "0", items: [leftCode.line] });
			marks.push({ column: "0", ...leftCode, ...(rightCode ? { twin: { column: "4", ...rightCode } } : {}) });
			pushMark(marksByLine, "0", leftCode);
		}
		if (rightCode) {
			ends.push({ column: "4", items: [rightCode.line] });
			marks.push({ column: "4", ...rightCode, ...(leftCode ? { twin: { column: "0", ...leftCode } } : {}) });
			pushMark(marksByLine, "4", rightCode);
		}
		connections.push({ id: `style:${index}`, tone: "same", label: null, ends, marks });
	});

	const columns: PaintedColumn[] = [
		{ ...codeColumnOf(rows, 0, "0", paths[0]?.path, marksByLine), corridor: 70 },
		{ ...matchColumnOf(styleLeft, "1", false, "tree", "tree"), plain: true, corridor: 70 },
		{ ...matchColumnOf(matchItems, "2"), plain: true, corridor: 70 },
		{ ...matchColumnOf(styleRight, "3", true, "tree", "tree"), plain: true, corridor: 70 },
		{ ...codeColumnOf(rows, 1, "4", paths[1]?.path, marksByLine) },
	];

	return { rows, connections, blocks: [], columns };
};
