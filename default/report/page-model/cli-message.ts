// ── THE UNIQUENESS MESSAGE GRAMMAR ──────────────────────────────────────────
//
// All three tools print the same sentence:
//
//   `LEFT` repeats `RIGHT` — score 0.73 (properties 0.91, methods 0.94)
//   `LEFT` repeats a part of `RIGHT` — score 0.54 (signature 0.52)
//
// A group of duplicates is ONE message that names every connection and, under
// it, the correspondences the page draws as lanes:
//
//   Group of duplicates:
//     src/a.ts ↔ src/b.ts
//       Properties — id a.ts:4 ↔ b.ts:4; title a.ts:5 ↔ b.ts:5
//
// The message has no score and no anchor word: its anchor is the place the
// linter attached it to, its members are the connections, and its tabs are the
// categories each connection draws.
//
// The rule may append a trailing note (`— compared without shared usage: …`);
// it is not part of the numbers and is carried only by the message text. The
// category list differs per tool, so nothing here knows any category name: an
// unknown id is simply carried, in the order it was printed.

import type { ScorePart, Side } from "./types";

/** The two shapes a message can state. */
export type MessageKind = "duplicate" | "duplicatedPart";

/** One message, taken apart. */
export interface ParsedMessage {
	readonly left: string;
	readonly right: string;
	readonly kind: MessageKind;
	readonly score: number;
	readonly breakdown: readonly ScorePart[];
}

/** `` `left` repeats [a part of] `right` — score N (id N, id N, …) ``, then anything. */
const GRAMMAR = /^`([^`]+)` repeats( a part of)? `([^`]+)` — score ([0-9]+(?:\.[0-9]+)?) \(([^)]*)\)/u;

/** One `id score` entry; `null` when the entry is not one. */
const partOf = (entry: string): ScorePart | null => {
	const split = entry.lastIndexOf(" ");
	if (split <= 0) return null;
	const id = entry.slice(0, split).trim();
	const score = Number(entry.slice(split + 1));

	return id.length === 0 || !Number.isFinite(score) ? null : { id, score };
};

/** One message, taken apart; `null` when the text is not a uniqueness message. */
export const parseMessage = (text: string): ParsedMessage | null => {
	const match = GRAMMAR.exec(text);
	if (match === null) return null;

	const [, left, partOfText, right, score, categories] = match;
	if (left === undefined || right === undefined || score === undefined || categories === undefined) return null;

	const breakdown: ScorePart[] = [];
	for (const entry of categories.split(", ")) {
		const part = partOf(entry.trim());
		if (part === null) return null;
		breakdown.push(part);
	}

	return {
		left,
		right,
		kind: partOfText === undefined ? "duplicate" : "duplicatedPart",
		score: Number(score),
		breakdown,
	};
};

/** One member of a group, placed where the message states it. */
export type GroupSide = Side;

/** One drawn correspondence: a name and the lines it joins on both sides. */
export interface GroupItem {
	readonly name: string;
	readonly leftPath: string;
	readonly leftLine: number;
	readonly rightPath: string;
	readonly rightLine: number;
}

/** One category tab of one connection: its label and the items drawn under it. */
export interface GroupCategory {
	readonly label: string;
	readonly items: readonly GroupItem[];
}

/** One pair inside a group: the two files and the tabs between them. */
export interface GroupConnection {
	readonly leftPath: string;
	readonly rightPath: string;
	readonly categories: readonly GroupCategory[];
}

/** A whole group message: the place it is filed at, its connections and its tabs. */
export interface ParsedGroupMessage {
	readonly kind: "groupOfDuplicates";
	/** The place the linter attached the message to; the message itself names no entity. */
	readonly anchor: GroupSide;
	/** One member per connection, in message order: its right-hand file. */
	readonly members: readonly GroupSide[];
	/** The number of connections the message states. */
	readonly count: number;
	/** A group prints no score of its own. */
	readonly score: number;
	readonly breakdown: readonly ScorePart[];
	readonly connections: readonly GroupConnection[];
}

/** The line a group message opens with. */
const GROUP_HEAD = "Group of duplicates:";

/** One `name path:line ↔ path:line` entry; `null` when it is not one. */
const itemOf = (entry: string): GroupItem | null => {
	const match = /^(.*)\s+(\S+):([0-9]+)\s*↔\s*(\S+):([0-9]+)$/u.exec(entry.trim());
	if (match === null) return null;
	const [, name, leftPath, leftLine, rightPath, rightLine] = match;
	if (name === undefined || leftPath === undefined || leftLine === undefined || rightPath === undefined || rightLine === undefined) return null;

	return {
		name: name.trim(),
		leftPath,
		leftLine: Number(leftLine),
		rightPath,
		rightLine: Number(rightLine),
	};
};

/** `Control flow` → `controlFlow`: the tab id a category label stands for. */
const categoryId = (label: string): string =>
	label
		.split(/\s+/u)
		.map((word, at) => (at === 0 ? word.toLowerCase() : `${word.charAt(0).toUpperCase()}${word.slice(1).toLowerCase()}`))
		.join("");

/**
 * A group message, taken apart:
 *
 *   Group of duplicates:
 *     src/a.ts ↔ src/b.ts
 *       Properties — id a.ts:4 ↔ b.ts:4; title a.ts:5 ↔ b.ts:5
 *
 * The message names no entity and prints no score: its anchor is the place the
 * linter attached it to, its members are the right-hand file of every
 * connection, and its tabs are the categories each connection draws.
 */
export const parseGroupMessage = (
	text: string,
	anchorPlace?: { readonly path: string; readonly line: number },
): ParsedGroupMessage | null => {
	const lines = text.split("\n");
	if (lines[0] !== GROUP_HEAD) return null;
	const connections: { leftPath: string; rightPath: string; categories: GroupCategory[] }[] = [];
	let current: (typeof connections)[number] | null = null;
	for (const line of lines.slice(1)) {
		if (line.trim() === "") continue;
		if (line.startsWith("    ")) {
			if (current === null) return null;
			const body = line.slice(4);
			const dash = body.indexOf(" — ");
			if (dash <= 0) return null;
			const label = body.slice(0, dash);
			const items: GroupItem[] = [];
			for (const entry of body.slice(dash + 3).split("; ")) {
				const item = itemOf(entry);
				if (item === null) return null;
				items.push(item);
			}
			current.categories.push({ label, items });
			continue;
		}
		if (!line.startsWith("  ")) return null;
		const body = line.slice(2);
		const arrow = body.indexOf(" ↔ ");
		if (arrow <= 0) return null;
		current = { leftPath: body.slice(0, arrow), rightPath: body.slice(arrow + 3), categories: [] };
		connections.push(current);
	}
	if (connections.length === 0) return null;

	const labels = [...new Set(connections.flatMap((connection) => connection.categories.map((category) => category.label)))];
	const members: GroupSide[] = connections.map((connection) => ({ name: "", path: connection.rightPath, line: 0 }));
	const breakdown: ScorePart[] = labels.map((label) => ({ id: categoryId(label), score: 0 }));

	return {
		kind: "groupOfDuplicates",
		anchor: { name: "", path: anchorPlace?.path ?? "", line: anchorPlace?.line ?? 0 },
		members,
		count: members.length,
		score: 0,
		breakdown,
		connections,
	};
};
