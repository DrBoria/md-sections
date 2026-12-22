import type { LineCell, LineRow } from "@md-code/sections/default/data-display/CodeDiff/rows/diff";
/** One row/cell as mark resolution needs it: the comparison's own row shape,
 *  widened only where a fold may nest rows. */
export type MarkCell = Omit<LineCell, "no"> & { readonly no: number | string };
export type MarkRow = Omit<LineRow, "cells" | "rows"> & {
	readonly cells: readonly (MarkCell | null)[];
	readonly rows?: readonly MarkRow[];
};
export interface MemberLinkEnd {
	readonly name: string;
	readonly key?: string;
	readonly line?: number;
	/** Exact character span of the matched piece inside the line's text, as the
	 *  data reported it. Painted as-is; a line-only end carries no span and no
	 *  word is looked up in the line. */
	readonly from?: number;
	readonly to?: number;
}
export interface MemberLink {
	readonly connectionId: string;
	readonly label?: string;
	readonly tone?: string;
	readonly leftColumn: string;
	readonly rightColumn: string;
	/** Null when the member does not exist on that side (one-sided link). */
	readonly left: MemberLinkEnd | null;
	readonly right: MemberLinkEnd | null;
	/** The reason's two element names, read from the observation (§5.0). */
	readonly leftName?: string;
	readonly rightName?: string;
	/** The observation's evidence when it differs from a plain match. */
	readonly x?: number;
	/** Nesting depth in the criteria column (0 = top level, 1 = a property of
	 *  the element observed above it). The domain names the hierarchy; the board
	 *  only indents the row. */
	readonly indent?: number;
}
