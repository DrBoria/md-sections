// ── THE AST AS A TREE, ONCE ─────────────────────────────────────────────────
//
// The parser hands its tree over as positional tuples:
// `[kind, label, block, kids, start, end, syntax, column, columnEnd, matched]`.
// This module turns that into records and lists the rows one tree column
// prints: ONLY a node some lane's place points at, plus its ancestors to the
// root (printed dimmed, with no lane). Nothing else is drawn (§5.0).

import type { ReportAstNode, ReportPair } from "@md-code/sections/default/report/model/types";
import type { ReportAstPlace } from "@md-code/sections/default/report/model/lanes/types";
import type { PaintedItem } from "@md-code/sections/default/report/model/pair/marks";

/** One AST node, addressed by the payload's own order. */
export interface AstNode {
	id: string;
	/** The parser's node kind (`CallExpression`), for a caller that needs it. */
	khind: string;
	/** The short word the payload writes at index 1 (`call`, `ident`, `var`). */
	word: string;
	/** The syntax name a tree column prints (`CallExpression`, `IfStatement`, …). */
	kind: string;
	line: string;
	/** The row a MULTI-LINE construct closes on. */
	endLine: string | null;
	column: number | null;
	columnEnd: number | null;
	children: AstNode[];
}

/** The two sides of a pair, in the order the payload writes them. */
const SIDES = ["left", "right"] as const;

const buildTree = (node: ReportAstNode | null | undefined, counter: { at: number }): AstNode | null => {
	if (!Array.isArray(node)) return null;
	const [kind, , , kids, start, end, syntax] = node;
	const record: AstNode = {
		id: `n${counter.at}`,
		khind: String(kind),
		word: String(node[1] ?? ""),
		kind: String(syntax ?? kind),
		line: String(start ?? ""),
		endLine: typeof end === "number" ? String(end) : null,
		column: typeof node[7] === "number" ? node[7] : null,
		columnEnd: typeof node[8] === "number" ? node[8] : null,
		children: [],
	};
	counter.at += 1;
	for (const kid of kids ?? []) {
		const child = buildTree(kid, counter);
		if (child) record.children.push(child);
	}

	return record;
};

/** The root of one side's tree, or `null` when the side was not parsed. */
export const astRootOf = (pair: ReportPair | null | undefined, side: 0 | 1): AstNode | null =>
	buildTree(pair?.analysis?.ast?.[SIDES[side]] ?? null, { at: 0 });

const lineRangeOf = (node: AstNode): readonly [number, number] | null => {
	if (node.line === "") return null;
	const start = Number(node.line);
	if (!Number.isFinite(start)) return null;
	const end = node.endLine === null || node.endLine === "" ? start : Number(node.endLine);

	return [start, Number.isFinite(end) ? end : start];
};

/** Does the node cover the lane place? Lines first, then columns when both know them. */
const coversPlace = (node: AstNode, place: ReportAstPlace): boolean => {
	const nodeLines = lineRangeOf(node);
	if (nodeLines === null) return false;
	const placeEnd = place.lineEnd ?? place.line;
	if (nodeLines[1] < place.line || nodeLines[0] > placeEnd) return false;
	if (place.column === undefined || place.columnEnd === undefined) return true;
	if (node.column === null || node.columnEnd === null) return true;
	const placeStartColumn = place.column;
	const placeEndColumn = place.columnEnd;

	return node.columnEnd >= placeStartColumn && node.column <= placeEndColumn;
};

interface CoveringNode {
	readonly node: AstNode;
	readonly chain: readonly AstNode[];
}

/** The DEEPEST node of the tree that covers the place, with its ancestor chain. */
const coveringNodeOf = (root: AstNode, place: ReportAstPlace): CoveringNode | null => {
	const found: { value: { readonly node: AstNode; readonly chain: readonly AstNode[]; readonly depth: number } | null } = {
		value: null,
	};
	const visit = (node: AstNode, ancestors: readonly AstNode[]): void => {
		const chain = [...ancestors, node];
		if (coversPlace(node, place) && (found.value === null || chain.length >= found.value.depth)) {
			found.value = { node, chain, depth: chain.length };
		}
		for (const child of node.children) visit(child, chain);
	};
	visit(root, []);
	const result = found.value;

	return result === null ? null : { node: result.node, chain: result.chain };
};

/** The lane places one side's tree rows may point at. */
const placesOf = (pair: ReportPair | null | undefined, side: 0 | 1): readonly { readonly place: ReportAstPlace; readonly match: boolean }[] =>
	(pair?.analysis?.ast?.lanes ?? []).flatMap((lane) => {
		const place = side === 0 ? lane.a : lane.b;
		return place === undefined ? [] : [{ place, match: lane.state === "match" }];
	});

/**
 * The row of the tree node covering one lane place: the deepest node whose
 * line (and column, when both know them) range covers the place.
 */
export const astEndRowOf = (
	pair: ReportPair | null | undefined,
	side: 0 | 1,
	place: ReportAstPlace,
): string | null => {
	const root = astRootOf(pair, side);
	if (root === null) return null;
	const cover = coveringNodeOf(root, place);

	return cover === null ? null : cover.node.id;
};

/**
 * The rows ONE tree column lists: every node some lane's place points at, plus
 * its ancestors to the root. A node a lane points at carries that lane's tone;
 * an ancestor is printed dimmed with no tone and no lane.
 */
export const astItemsOf = (pair: ReportPair | null | undefined, side: 0 | 1): PaintedItem[] => {
	const rows: PaintedItem[] = [];
	const places = placesOf(pair, side);
	if (places.length === 0) return rows;
	const root = astRootOf(pair, side);
	if (root === null) return rows;
	const selected = new Set<string>();
	const toneOf = new Map<string, "same" | "differs">();
	for (const entry of places) {
		const cover = coveringNodeOf(root, entry.place);
		if (cover === null) continue;
		for (const node of cover.chain) selected.add(node.id);
		const current = toneOf.get(cover.node.id);
		if (entry.match || current === undefined) toneOf.set(cover.node.id, entry.match ? "same" : "differs");
	}
	const walk = (node: AstNode, depth: number): void => {
		if (!selected.has(node.id)) return;
		const tone = toneOf.get(node.id);
		rows.push({
			id: node.id,
			text: node.kind,
			line: node.line,
			indent: depth,
			...(tone === undefined ? {} : { tone }),
		});
		for (const child of node.children) walk(child, depth + 1);
	};
	walk(root, 0);

	return rows;
};
