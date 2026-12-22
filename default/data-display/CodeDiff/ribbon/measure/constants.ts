import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants";
const round = (v: number): number => Math.round(v * 10) / 10;
/** Band thicknesses by lane kind (see `RIBBON` for why each value). Exported so
 *  the slot packer's headroom uses the SAME label band budget. */
export const LABEL_THICKNESS = RIBBON.LabelThickness;
const RED_THICKNESS = RIBBON.RedThickness;
const GAP_THICKNESS = RIBBON.GapThickness;
const ADJACENT = RIBBON.Adjacent;
/** Half-thickness of a gap end: the thin inter-line tip BETWEEN rows. */
const GAP_HALF = RIBBON.GapHalf;
/** The band thickness of one lane, before any slot packing shrinks it. */
const thicknessOf = (label: string | null, gapEnded: boolean, rowHeight: number): number => {
	// A labelled gap lane is as thick as any labelled lane (green = same
	// mechanics as red). Only an UNLABELLED gap lane is the thin hairline.
	if (gapEnded && label === null) return GAP_THICKNESS;
	return Math.min(label === null ? RED_THICKNESS : LABEL_THICKNESS, rowHeight);
};
export { round, ADJACENT, GAP_HALF, thicknessOf };
