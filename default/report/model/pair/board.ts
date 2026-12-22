// ── THE BOARD MODEL ────────────────────────────────────────────────────────
//
// The three-column board of one pair and one mode: code · criteria · code.
// The two code columns list the aligned source rows, one item per real line,
// in file order; the middle column lists the reasons the matcher compared.
// Connections join a code line to its reason row and to the line on the other
// side; the board measures the rows and draws every ribbon itself.
//
// No line is searched for a word: the code mark is the span the observation
// carried (`from`/`to`), painted as-is.

import { diffLines } from "@md-code/sections/default/data-display/CodeDiff/model/index";
import type {
	LegacyColumn,
	LegacyItem,
	LineRow,
	MemberLink,
	Ribbon,
	RibbonEnd,
	RibbonTextAnchor,
} from "@md-code/sections/default/data-display/CodeDiff/model/index";
import { reasonOf } from "@md-code/sections/default/report/model/lanes/words";
import type { ReportPair } from "@md-code/sections/default/report/model/types";
import type {
	PairBoardView,
	PairLanesContext,
} from "@md-code/sections/default/report/PairBrowser/view";
import { marksFor } from "./marks";
import { flatten, spanOf, textOf } from "./text";

/** One column of items: only the rows that carry a cell in this column. */
const columnOf = (
	rows: readonly LineRow[],
	lanes: readonly Ribbon[],
	index: 0 | 1,
	path: string | undefined,
	parentLine: number | string | undefined,
	blockParent: boolean,
	corridor?: number,
): LegacyColumn => {
	const id = String(index);
	const items: LegacyItem[] = [];
	for (const row of rows) {
		const cell = row.cells?.[index];
		if (!cell) continue;
		const line = String(cell.no);
		items.push({
			id: line,
			plate: line,
			text: textOf(cell),
			...(blockParent ? { blockParent: parentLine != null && line === String(parentLine) } : {}),
			marks: marksFor(lanes, id, line),
		});
	}

	return {
		id,
		mirrored: index === 1,
		ratio: 2,
		path,
		scrollX: "source",
		scrollY: "code",
		...(corridor === undefined ? {} : { corridor }),
		...(typeof parentLine === "number" ? { startLine: parentLine } : {}),
		items,
	};
};

/** Everything one pair needs to be drawn: the aligned rows, the lanes, the columns. */
export interface PairBoard extends PairBoardView {
	readonly rows: readonly LineRow[];
}

export interface PairBoardOptions {
	/**
	 * Whether a column marks its entity's declaration line (`blockParent`). Only
	 * the entity domains do; the component one never did, and its board must keep
	 * handing over exactly what it handed over before.
	 */
	readonly blockParent?: boolean;
}

interface ReasonRow {
	readonly id: string;
	readonly text: string;
	readonly indent?: number;
}

/**
 * Build everything code-diff needs for one pair and one selected signal: the
 * aligned code rows, the criteria reasons, and one lane per observation joining
 * the left code line, its reason, and the right code line.
 */
export const buildPairBoard = (
	pair: ReportPair,
	signal: string,
	context?: Partial<PairLanesContext> & Partial<PairBoardOptions>,
): PairBoard => {
	const { rows } = diffLines(spanOf(pair.left), spanOf(pair.right));
	const flat = flatten(rows);
	const links: readonly MemberLink[] = pair.links?.[signal] ?? [];
	const blockParent = context?.blockParent === true;
	const corridor = context?.gutter ?? 220;

	const reasons: ReasonRow[] = [];
	const connections: Ribbon[] = [];
	const used = new Set<string>();
	links.forEach((link, order) => {
		const left = link.left;
		const right = link.right;
		const base = link.connectionId !== "" ? link.connectionId : `row:${String(order)}`;
		let id = base;
		let copy = 2;
		while (used.has(id)) {
			id = `${base}#${String(copy)}`;
			copy += 1;
		}
		used.add(id);

		const state = link.tone === "differs" || link.tone === "diff" ? "mismatch" : "match";
		reasons.push({
			id,
			text: reasonOf(link.leftName ?? "", link.rightName ?? "", state, link.x),
			...(link.indent === undefined || link.indent === 0 ? {} : { indent: link.indent }),
		});

		const leftColumn = link.leftColumn ?? "0";
		const rightColumn = link.rightColumn ?? "1";
		const ends: RibbonEnd[] = [];
		const anchors: RibbonTextAnchor[] = [];
		const leftAnchor =
			left?.line !== undefined && left.from != null && left.to != null
				? { column: leftColumn, line: String(left.line), from: left.from, to: left.to }
				: null;
		const rightAnchor =
			right?.line !== undefined && right.from != null && right.to != null
				? { column: rightColumn, line: String(right.line), from: right.from, to: right.to }
				: null;

		if (left !== null && left.line !== undefined) {
			ends.push({ column: leftColumn, rows: [String(left.line)] });
		}
		ends.push({ column: "2", rows: [id] });
		if (right !== null && right.line !== undefined) {
			ends.push({ column: rightColumn, rows: [String(right.line)] });
		}
		if (leftAnchor !== null) {
			anchors.push({
				...leftAnchor,
				...(rightAnchor === null
					? {}
					: {
							duplicate: {
								column: rightAnchor.column,
								line: rightAnchor.line,
								from: rightAnchor.from,
								to: rightAnchor.to,
							},
						}),
			});
		}
		if (rightAnchor !== null) {
			anchors.push({
				...rightAnchor,
				...(leftAnchor === null
					? {}
					: { duplicate: { column: leftAnchor.column, line: leftAnchor.line, from: leftAnchor.from, to: leftAnchor.to } }),
			});
		}

		connections.push({
			id,
			...(link.label === undefined ? {} : { label: link.label }),
			tone: link.tone ?? (left !== null && right !== null ? "duplicate" : "unique"),
			ends,
			...(anchors.length === 0 ? {} : { anchors }),
		});
	});

	const reasonColumn: LegacyColumn = {
		id: "2",
		title: "criteria",
		mirrored: false,
		plain: true,
		ratio: 1,
		scrollX: "criteria",
		scrollY: "code",
		corridor,
		items: reasons.map((reason) => ({
			id: reason.id,
			text: reason.text,
			...(reason.indent === undefined ? {} : { indent: reason.indent }),
		})),
	};
	const paths = pair.columns ?? [{}, {}];

	return {
		rows,
		connections,
		columns: [
			columnOf(flat, connections, 0, paths[0]?.path, pair.left?.startLine, blockParent, corridor),
			reasonColumn,
			columnOf(flat, connections, 1, paths[1]?.path, pair.right?.startLine, blockParent),
		],
	};
};
