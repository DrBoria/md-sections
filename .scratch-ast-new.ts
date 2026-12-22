// ── THE AST BOARD ───────────────────────────────────────────────────────────
//
// Five columns: code, tree, code (where the two sides intersect), tree, code.
// The tree columns print the PARSER'S KIND NAME per node, one line per node,
// indented by nesting. The middle carries ONLY the matched BLOCKS — one line per
// block, the block's own `kind:kind` form — never a line per tree node.
//
// ONE LANE PER BLOCK, BOTH SIDES IN THE SAME LANE:
//
//   the block's rows  ←→  its construct  ←→  the block's own line  ←→  its construct  ←→  its rows
//
// A block index is ONE matched pair, so both sides of it are the same subject.
//
// ONE LANE PER BLOCK FORM, MANY SEGMENTS — ONE MIDDLE WORD:
//
//   the same block form (`if:if`, `return:return`) on several rows is the SAME
//   word at a different place, so its arcs are ONE lane: the word happens ONCE,
//   the caption names the form (`if:if`), and every block is one segment of the
//   lane — its own head rows on each code column, its construct on each tree
//   column and its own middle row `m:<index>` on column `2`. Two blocks of one
//   form on neighbouring rows share the wall, so the board paints the shared
//   caption ONCE instead of gluing two captions into one text node — the same
//   law the Structure tab follows (`mergeLane` in the report, ONE word, MANY
//   segments).

import type { PairRange, ReportPair, ReportPairEnd, ReportPairRow, ReportPairSpan } from "@md-code/sections/default/report/model/types";
import type { PaintedColumn, PaintedMark } from "@md-code/sections/default/report/model/pair/marks";
import { columnOf } from "@md-code/sections/default/report/model/lanes/paint";
import { withCorridor } from "@md-code/sections/default/report/model/lanes/paint";
import { laneCaptionOf } from "@md-code/sections/default/report/model/lanes/words";
import { astItemsOf, astRootOf, eachNode } from "@md-code/sections/default/report/model/lanes/tree";
import type { AstNode } from "@md-code/sections/default/report/model/lanes/tree";

/** One ribbon of the AST board: the block, its ends, and the heads it underlines. */
export interface AstLane {
	id: string;
	tone: string;
	label: string | null;
	ends: ReportPairEnd[];
	marks: readonly PairRange[];
	segments: readonly ReportPairSpan[];
}

/** The caption one AST block carries: its `kind:kind` form, and only when the
 *  block is not fully identical its share at the END (`if:if · 50%`). No prose,
 *  no state word — how the block ended is the ribbon's own shape. The percent
 *  arrives as `"50"` when under 100 and `null` when the block is identical. */
const blockCaptionOf = (form: string, percent: number | string | null | undefined): string => {
	if (percent === null || percent === undefined) return form;
	const value = Number(percent);
	if (!Number.isFinite(value) || value >= 100) return form;

	return `${form} · ${String(Math.round(value))}%`;
};

/**
 * What the AST group actually MATCHED: one row per block, each carrying the
 * block's OWN caption — its `kind:kind` form (`if:if`, `var:const`,
 * `cond:cond`), and ` · N%` when the block is not identical.
 * The rows come from the data (`ast.blocks`), so the verdict and the block count
 * the same blocks; ONE LINE PER MATCHED BLOCK, never one line per tree node.
 * Pieces compared and NOT corresponding (`ast.unmatched`) get a row too: they
 * were compared and did not correspond, and the column carries their form alone.
 */
export const astMatchOf = (pair: ReportPair | null | undefined): { id: string; text: string }[] => [
	...(pair?.analysis?.ast?.blocks ?? []).map((block) => ({
		id: `m:${block.index}`,
		text: blockCaptionOf(block.form, block.percent),
	})),
	// A ONE-SIDED piece has no counterpart, so it has no MATCH row: it exists on one
	// side only, and its green stub lane is its whole statement. The remainder is a
	// non-matching piece that has a counterpart but no observed share — form alone.
	...(pair?.analysis?.ast?.unmatched ?? [])
		.filter((block) => block.oneSided !== true)
		.map((block) => ({ id: `m:${block.index}`, text: block.form })),
];

/** The corridor of the AST frame: the tree strips are narrow captions, so every
 *  gap of this layout is 70px whatever the reader picked for a source board. */
const AST_CORRIDOR = 70;

/** The mono cell metrics of the board: the row's own left pad, the text span's
 *  pad, and the monospace advance at the report's regular size (12.5px → the
 *  7.5px-per-character advance of a 0.6em mono). Every number the board's own
 *  styles set; every strip is measured against them, so a word fits and never
 *  ellipsizes. */
const ROW_CELL_PAD_PX = 8;
const TEXT_SPAN_PAD_PX = 8;
const MONO_CHAR_PX = 7.5;

/** The px width the board indents one nesting level by — the row's own indent
 *  step (the CodeDiff row's indent size, 16px). The deepest nest a tree column
 *  draws is measured from the payload, never a fixed count. */
const INDENT_STEP_PX = 16;

/** The px width one tree column needs so its longest row (the deepest indent it
 *  draws plus its longest PARSER KIND NAME, measured from the payload itself)
 *  fits without an ellipsis: the indent, the kind name, the cell pads, a hair for
 *  a scrollbar. Derived from the measure, never a bare number. */
const treeColumnWidthOf = (widestText: number, deepest: number): number => {
	const text = widestText === 0 ? 0 : Math.ceil(widestText * MONO_CHAR_PX);

	return Math.ceil(deepest * INDENT_STEP_PX) + text + ROW_CELL_PAD_PX + TEXT_SPAN_PAD_PX + 4;
};

/** The px width the middle `kind:kind` strip needs: the longest form of the block
 *  list (its caption plus the ` · 99%` share tail), the cell pads and a hair. */
const matchColumnWidthOf = (widestForm: number): number => {
	const text = widestForm === 0 ? 0 : Math.ceil((widestForm + 6) * MONO_CHAR_PX); // " · 99%" is the widest tail

	return text + ROW_CELL_PAD_PX + TEXT_SPAN_PAD_PX + 4;
};

/** The longest PARSER KIND NAME the tree rows draw across both sides, and the
 *  deepest nest the block rows reach: the board prints a node as its kind name
 *  (`IfStatement`, `PropertyAccessExpression`, `StringLiteral`…) and nothing
 *  wider ever lands in the strip. */
const widestTreeTextOf = (pair: ReportPair | null | undefined): { widest: number; deepest: number } => {
	const side = (root: AstNode | null): { widest: number; deepest: number } => {
		if (root === null) return { widest: 0, deepest: 0 };
		let widest = root.kind.length;
		let deepest = 0;
		const walk = (node: AstNode, depth: number): void => {
			if (node.kind.length > widest) widest = node.kind.length;
			if (depth > deepest) deepest = depth;
			for (const child of node.children) walk(child, depth + 1);
		};
		walk(root, 0);

		return { widest, deepest };
	};
	const left = side(astRootOf(pair, 0));
	const right = side(astRootOf(pair, 1));

	return { widest: Math.max(left.widest, right.widest), deepest: Math.max(left.deepest, right.deepest) };
};

/** The longest form the block list carries — a `kind:kind` string (the widest on
 *  the board) or the percent tail the caption adds. */
const widestFormOf = (pair: ReportPair | null | undefined): number => {
	const blocks = pair?.analysis?.ast?.blocks ?? [];
	const unmatched = pair?.analysis?.ast?.unmatched ?? [];
	let widest = 0;
	for (const form of [...blocks, ...unmatched].map((block) => block.form)) {
		if (form.length > widest) widest = form.length;
	}

	return widest;
};

/** The five columns of the AST board, in drawing order. */
export const astColumnsOf = (
	list: readonly ReportPairRow[],
	pair: ReportPair | null | undefined,
	chosen: ReadonlySet<string>,
	marksAtFor: (column: string) => ((line: string | number | undefined) => readonly PaintedMark[]) | null,
): readonly PaintedColumn[] => {
	// The tree columns are FIXED-width strips: the longest PARSER KIND NAME the
	// payload carries (`PropertyAccessExpression` is the widest at 23 characters)
	// prints WHOLE at its own depth — no `ratio` for the code to steal, no
	// ellipsis anywhere: the code keeps its own share and never widens for the
	// tree.
	const widest = widestTreeTextOf(pair);
	const treeWidth = treeColumnWidthOf(widest.widest, widest.deepest);
	const matchWidth = matchColumnWidthOf(widestFormOf(pair));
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
		width: treeWidth,
		cap: true,
		plain: true,
		scrollX: "tree",
		scrollY: "tree",
		items: astItemsOf(pair, side),
	});
	// The middle column is the MATCH, not the code: one row per BLOCK, stating the
	// block's form (`if:if`, `var:const`, `cond:cond`) and ` · N%` when the block
	// is not identical — never a line per tree node, never a state word: the
	// ribbon's own shape says how the block ended. Its own width fits the longest
	// form, so the strip never ellipsizes either.
	const match: PaintedColumn = {
		id: "2",
		mirrored: false,
		width: matchWidth,
		plain: true,
		scrollY: "code",
		items: astMatchOf(pair).map((entry) => ({ id: entry.id, text: entry.text })),
	};

	// 0 code · 1 tree · 2 match · 3 tree · 4 code — the frame states its own corridors.
	return withCorridor([code(0, "0", false), tree(0, "1", false), match, tree(1, "3", true), code(1, "4", true)], AST_CORRIDOR);
};

// The kinds whose `columnEnd` is the CLOSING bracket, possibly on another row: their own
// head is two ranges (opening and closing). Everything else has one token on its row.
const BRACED_HEADS = new Set(["ObjectLiteralExpression", "ArrayLiteralExpression"]);

const headSpans = (root: AstNode): boolean => BRACED_HEADS.has(root.khind) && root.endLine !== null && root.endLine !== root.line;

const headMarksOf = (root: AstNode, column: string): PairRange[] => {
	if (root.from === null || root.to === null || root.line === "") return [];
	const marks: PairRange[] = headSpans(root)
		? [
				{ column, line: root.line, from: root.from, to: root.from + 1 },
				{ column, line: String(root.endLine), from: root.to - 1, to: root.to },
			]
		: [{ column, line: root.line, from: root.from, to: root.to }];

	return marks.filter((mark) => mark.to > mark.from);
};

const headLinesOf = (root: AstNode): string[] => {
	const lines = [root.line];
	if (headSpans(root)) lines.push(String(root.endLine));

	return lines.filter((line) => line !== "");
};

/** The slug part of the lane id: the caption word without spaces (`<group>:<word>:<n>`). */
const wordSlugOf = (label: string): string => label.replace(/\s+/g, "-");

/**
 * ONE LANE PER BLOCK FORM, MANY SEGMENTS. Blocks that carry the SAME middle word
 * (`if:if`, `return:return`, or `bin:bin` and `bin:bin · 50%` that carry the same
 * caption) and the same tone merge into ONE arc — ONE id `ast:<form-slug>:<n>`,
 * ONE caption, one segment per block: the block's own head rows on each code
 * column, its construct on each tree column and its own middle row `m:<index>`
 * on column `2`. `ends` is the union over the group and `marks` every range of
 * every covered block, so the board paints the shared caption ONCE while each
 * ribbon still reaches its own rows — the Structure tab's law, one word, many
 * segments. One-sided (`unmatched` with `oneSided`) pieces keep the one-sided row
 * shape and carry NO middle row: a stub is the SAME segment with one side empty.
 */
export const astConnectionsOf = (pair: ReportPair | null | undefined): AstLane[] => {
	// The block's own `kind:kind` form, NOTHING ELSE: the form pairs the two sides
	// (`if:if`, `var:const`, `call:call`), and only when the block is not fully
	// identical its share rides at the END (`if:if · 50%`). No `same`, no `differs`,
	// no `one side only` — how the block ended is the ribbon's own shape.
	const captions = new Map<number, string>();
	for (const block of pair?.analysis?.ast?.blocks ?? []) captions.set(block.index, blockCaptionOf(block.form, block.percent));
	for (const block of pair?.analysis?.ast?.unmatched ?? []) captions.set(block.index, block.form);
	// The pieces that were compared and did not correspond: they get a lane too, in the
	// `differs` tone — their rows are on the board and silence about them read as a bug.
	const unmatched = new Set((pair?.analysis?.ast?.unmatched ?? []).map((block) => block.index));
	const oneSided = new Set((pair?.analysis?.ast?.unmatched ?? []).filter((block) => block.oneSided === true).map((block) => block.index));
	const sides = ([0, 1] as const).map((side) => {
		const byBlock = new Map<number, AstNode>();
		eachNode(astRootOf(pair, side), (node) => {
			if (node.ownBlock < 0) return;
			byBlock.set(node.ownBlock, node);
		});

		return { codeColumn: side === 0 ? "0" : "4", treeColumn: side === 0 ? "1" : "3", byBlock };
	});

	interface ArcGroup {
		label: string;
		tone: string;
		/** The blocks of this form in ascending block order. */
		blocks: number[];
	}
	// ONE GROUP PER (caption, tone): the form of every block decides its group, and
	// `ast:<form-slug>:<n>` numbers the arcs of the tab exactly like the Structure
	// tab's `structure:<word>:<n>`.
	const groups = new Map<string, ArcGroup>();
	const groupOrder: string[] = [];
	const blocks = new Set<number>();
	for (const { byBlock } of sides) for (const block of byBlock.keys()) blocks.add(block);
	for (const block of [...blocks].sort((a, b) => a - b)) {
		const sidesSeen = sides.filter(({ byBlock }) => byBlock.has(block)).length;
		const tone = sidesSeen === 1 || unmatched.has(block) ? "differs" : "same";
		// A one-sided piece carries NO middle word — its stub has no `m:<index>` row.
		const label = captions.get(block) ?? "";
		if (label === "") continue;
		const key = `${label}\u0000${tone}`;
		const existing = groups.get(key);
		if (existing === undefined) {
			groups.set(key, { label, tone, blocks: [block] });
			groupOrder.push(key);
			continue;
		}
		existing.blocks.push(block);
	}

	const lanes: AstLane[] = [];
	const laneCount = new Map<string, number>();
	for (const key of groupOrder) {
		const group = groups.get(key);
		if (group === undefined) continue;
		const label = group.label;
		const tone = group.tone;
		const ends: ReportPairEnd[] = [];
		const marks: PairRange[] = [];
		const segments: ReportPairSpan[] = [];
		// Add one end item to the union, skipping a row another block already stated.
		const addEnd = (column: string, item: string): void => {
			const found = ends.find((end) => end.column === column);
			if (found === undefined) ends.push({ column, items: [item] });
			else if (!found.items.includes(item)) ends[ends.indexOf(found)] = { column, items: [...found.items, item] };
		};
		for (const block of group.blocks) {
			const codeLines: { "0": string[]; "4": string[] } = { "0": [], "4": [] };
			let sideCount = 0;
			for (const { codeColumn, treeColumn, byBlock } of sides) {
				const root = byBlock.get(block);
				// An unpaired block exists on one side only: that side's head is the whole lane.
				if (root === undefined) continue;
				sideCount += 1;
				marks.push(...headMarksOf(root, codeColumn));
				const lines = headLinesOf(root);
				if (lines.length > 0) {
					for (const line of lines) {
						addEnd(codeColumn, line);
						codeLines[codeColumn as "0" | "4"].push(line);
					}
				}
				addEnd(treeColumn, root.id);
			}
			if (sideCount === 0 || (codeLines["0"].length === 0 && codeLines["4"].length === 0)) continue;
			const stub = oneSided.has(block) || sideCount === 1;
			// ONE SEGMENT PER BLOCK: its own head rows on each side, and its own middle
			// row when the block is matched (a stub has no counterpart and no middle row).
			const segment: ReportPairSpan = { left: [...codeLines["0"]], right: [...codeLines["4"]] };
			segments.push(segment);
			if (!stub) addEnd("2", `m:${block}`);
		}
		if (segments.length === 0) continue;
		// ONE BLOCK, ONE DUPLICATE: each block's range in the left code column and its
		// range in the right one are the same construct, so each carries the other and a
		// hover lights both.
		const left = marks.filter((mark) => mark.column === "0");
		const right = marks.filter((mark) => mark.column === "4");
		for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
			const a = left[index];
			const b = right[index];
			if (a === undefined || b === undefined) continue;
			a.twin = { column: b.column, line: b.line, from: b.from, to: b.to };
			b.twin = { column: a.column, line: a.line, from: a.from, to: a.to };
		}
		// The segments keep the order of the blocks they came from, so the lanes read
		// top-down; `ast:<form-slug>:<n>` numbers the arcs of the tab from 1.
		const word = wordSlugOf(label);
		const laneIndex = (laneCount.get(word) ?? 0) + 1;
		laneCount.set(word, laneIndex);
		lanes.push({
			id: `ast:${word}:${String(laneIndex)}`,
			tone,
			label: laneCaptionOf(label, ends, tone === "differs" ? "differs" : "same"),
			ends,
			marks,
			segments,
		});
	}

	return lanes;
};
