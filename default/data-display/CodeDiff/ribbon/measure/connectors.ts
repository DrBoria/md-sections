import type { Ribbon, RibbonConnector } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types";
import { round } from "./constants";
import { connectorPath, corridorEdges } from "./boxes";
import type { MeasuredEnd, PairContext, RibbonColumnBox } from "./boxes";

/** One connector between neighbouring ends: ONE unbroken smooth strip covering
 *  both ends' rows and the corridor between them — the single geometry every
 *  ribbon uses, whether it has two ends or N. There is no second, angular
 *  variant: a ribbon always bends through the corridor with one cubic. */
const connectorOf = (left: MeasuredEnd, right: MeasuredEnd, ctx: PairContext): RibbonConnector | null => {
	if (left.box === null || right.box === null) return null;
	const edges = corridorEdges(left, right, ctx);
	if (edges === null) return null;
	const { ax, bx } = edges;
	const height = Math.max(left.box.bottom - left.box.top, right.box.bottom - right.box.top);

	return {
		from: left.column,
		to: right.column,
		path: connectorPath(left.box, right.box, edges),
		height: round(height),
		cx: round((ax + bx) / 2),
		cy: round((Math.max(left.box.top, right.box.top) + Math.min(left.box.bottom, right.box.bottom)) / 2),
	};
};

/** Every connector of a measured ribbon, neighbouring end to neighbouring end. */
const connectorsOf = (ends: readonly MeasuredEnd[], ctx: PairContext): RibbonConnector[] => {
	const out: RibbonConnector[] = [];
	for (let i = 0; i < ends.length - 1; i += 1) {
		const left = ends[i];
		const right = ends[i + 1];
		if (left === undefined || right === undefined) continue;
		const connector = connectorOf(left, right, ctx);
		if (connector !== null) out.push(connector);
	}
	return out;
};

export interface MeasureArgs {
	readonly ribbon: Ribbon;
	readonly columns: readonly RibbonColumnBox[];
	readonly lookup: AnchorLookup;
	readonly rowHeight: number;
	/** The lane's natural band (where the slot packer starts it). */
	readonly shift?: number;
	/** The allocated band thickness (label / red / gap) when the packer shrank it. */
	readonly thickness?: number;
	/** The allocated absolute Y of the lane's band (its slot centre). */
	readonly plateau?: number;
	/** The row ids OTHER ribbons place on each column (the blocks a lone end
	 *  hugs). A one-ended ribbon's synthetic gap end aims at the gap above the
	 *  opposite block's first row / below its last row — never into mid-air. */
	readonly placed?: ReadonlyMap<string, readonly string[]>;
}
export { connectorOf, connectorsOf };
