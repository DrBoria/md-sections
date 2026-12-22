import type { MarkRow } from "./types";
import { cellText } from "./text";
// `\b` in a JS regex is ASCII-word based (`\w` = [A-Za-z0-9_]): a boundary holds at
// a position when exactly one of the two neighbouring characters is a word
// character (nothing outside the string is one). Stated once, here, so finding a
// name never needs a pattern assembled from data.
const WORD_CHAR_RE = /[A-Za-z0-9_]/;

const isWordAt = (text: string, index: number): boolean => {
	const char = text.charAt(index);
	return char !== "" && WORD_CHAR_RE.test(char);
};

const isBoundaryAt = (text: string, index: number): boolean => isWordAt(text, index - 1) !== isWordAt(text, index);

export const rangeOf = (text: string, name: string): { from: number; to: number } | null => {
	if (!name) return null;
	// The first occurrence of the name that sits on a word boundary — the match
	// `\b<name>\b` finds, with no regex built from the name.
	for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + 1)) {
		if (isBoundaryAt(text, at) && isBoundaryAt(text, at + name.length)) return { from: at, to: at + name.length };
	}
	return null;
};

/** A located row range: the line the data named, plus its exact span when the
 *  data carried one. A line-only location has no `from`/`to` — no word is ever
 *  looked up in the text to invent one. */
export interface Located {
	readonly line: string;
	readonly from?: number;
	readonly to?: number;
}

export interface LocateArgs {
	readonly rows: readonly MarkRow[];
	readonly column: number;
	readonly name: string;
	readonly predicate?: (text: string) => boolean;
	readonly line?: number;
	/** Exact span on `line`, when the caller already resolved it upstream. When a
	 *  span is given, it is honoured (clamped to the line's end) and the text is
	 *  NEVER searched for the name. */
	readonly from?: number;
	readonly to?: number;
}

/** The caller's explicit span, clamped to the cell's text. A span past the
 *  line's end (a multi-line element) paints from `from` to the line's end.
 *  Null when no usable `from` was given — never a search. */
const explicitSpan = (args: LocateArgs, text: string, line: string): Located | null => {
	const { from, to } = args;
	if (from === undefined || !Number.isInteger(from) || from < 0 || from >= text.length) return null;
	const end = to === undefined || !Number.isInteger(to) ? text.length : Math.min(to, text.length);
	if (end <= from) return null;

	return { line, from, to: end };
};

/** The row range in ONE row's cell. An explicit span WINS and is never replaced
 *  by a name search; when the data names only a line, the row IS that line and
 *  no word range is invented; only an end that names neither a span nor a line
 *  falls back to searching the cell text for its name. */
const locatedIn = (row: MarkRow, args: LocateArgs): Located | null => {
	const cell = row.cells[args.column];
	if (!cell || cell.no == null) return null;
	const text = cellText(cell);
	if (args.predicate && !args.predicate(text)) return null;
	const line = String(cell.no);
	const asked = args.line == null ? null : String(args.line);
	if (args.from !== undefined || args.to !== undefined) {
		// A span belongs to the line it was resolved on; other rows cannot use it.
		if (asked !== null && line !== asked) return null;
		return explicitSpan(args, text, line);
	}
	if (asked !== null) return line === asked ? { line } : null;
	const range = rangeOf(text, args.name);
	return range === null ? null : { line, from: range.from, to: range.to };
};

/** The row (and span, when the data named one) in one column's rows; the asked
 *  line wins, and a line-only end never searches the text. */
export const locate = (args: LocateArgs): Located | null => {
	const visit = (list: readonly MarkRow[]): Located | null => {
		for (const row of list) {
			if (row.type === "fold") {
				const nested = row.rows ? visit(row.rows) : null;
				if (nested !== null) return nested;
				continue;
			}
			const found = locatedIn(row, args);
			if (found !== null) return found;
		}

		return null;
	};

	return visit(args.rows);
};
