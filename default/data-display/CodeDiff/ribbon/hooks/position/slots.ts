import type {
	Ribbon,
	MeasuredRibbon,
	RibbonNatural,
} from "@md-code/sections/default/data-display/CodeDiff/ribbon/types";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants";
/** A corridor slot: the vertical extent a lane's plateau claims (a Box without x). */
type Slot = Pick<Box, "top" | "bottom">;

/** The board's vertical row bounds: the top of the first visible row and the
 *  bottom of the last. The packing span is clamped to this band so a crowded
 *  corridor can never push a slot above the code or below it. */
export interface BoardBounds {
	readonly top: number;
	readonly bottom: number;
}

const GAP = RIBBON.PackGap;
const MIN_THICKNESS = RIBBON.MinThickness;

interface Lane {
	readonly at: number;
	readonly natural: RibbonNatural;
}

export interface Positioned {
	readonly ribbon: Ribbon;
	readonly shape: MeasuredRibbon;
	/** The shift applied to this lane's plateau (`slotCentre - naturalCentre`). */
	readonly shift: number;
	/** The disjoint vertical band allocated to this lane inside its corridor. */
	readonly slot: Slot;
}

const slotOf = (natural: RibbonNatural): Slot => ({
	top: natural.center - natural.thickness / 2,
	bottom: natural.center + natural.thickness / 2,
});

const stackOf = (ts: readonly number[], gap: number): number =>
	ts.reduce((sum, t) => sum + t, 0) + gap * Math.max(0, ts.length - 1);

/** Last-resort fit: shrink thicknesses so their sum EXACTLY fills the room left
 *  after `gap`, keeping a `MIN_THICKNESS` minimum when affordable, never < 0. */
const fitBand = (ts: readonly number[], band: number, gap: number): number[] => {
	const room = Math.max(0, band - gap * Math.max(0, ts.length - 1));
	const sum = ts.reduce((acc, t) => acc + t, 0);
	if (sum <= room) return [...ts];
	if (room <= 0) return ts.map(() => 0);
	const minimum = MIN_THICKNESS * ts.length;
	if (room >= minimum && sum > 0) {
		const extra = room - minimum;
		return ts.map((t) => MIN_THICKNESS + (extra * t) / sum);
	}
	const scale = room / sum;
	return ts.map((t) => t * scale);
};

/** Place the stack inside `[lo, hi]` by construction (precondition: it fits).
 *  Hugs the natural centres, then a uniform shift-up or a contiguous fallback. */
const place = (desired: readonly number[], ts: readonly number[], gap: number, lo: number, hi: number): number[] => {
	const n = ts.length;
	if (n === 0) return [];
	const tops: number[] = [];
	for (let i = 0; i < n; i += 1) {
		const prev = tops[i - 1];
		const prevT = ts[i - 1];
		const floor = prev !== undefined && prevT !== undefined ? prev + prevT + gap : lo;
		tops.push(Math.max(desired[i] ?? floor, floor));
	}
	const lastT = ts[n - 1];
	if (lastT === undefined) return tops;
	const overflow = (tops[n - 1] ?? 0) + lastT - hi;
	if (overflow <= 0) return tops;
	// A uniform shift preserves every gap; feasible because the stack fits the band.
	if ((tops[0] ?? lo) - overflow >= lo) return tops.map((top) => top - overflow);
	// Desired spread cannot fit: lay the (already fitted) stack contiguously from lo.
	const packed: number[] = [];
	for (let i = 0; i < n; i += 1) {
		const prev = packed[i - 1];
		const prevT = ts[i - 1];
		packed.push(prev !== undefined && prevT !== undefined ? prev + prevT + gap : lo);
	}
	return packed;
};

/** Pack one corridor's lanes into disjoint slots inside `[lo, hi]`.
 *
 *  Every lane asks for its natural thickness (a labelled lane is wider than a
 *  red lane, a gap stub is a hairline). Keep the pack gap while the whole stack
 *  fits; otherwise close it. When the stack still overflows, ONE fit law shrinks
 *  every slot proportionally to its natural thickness (fitBand) — the band
 *  itself NEVER grows. Every slot stays inside `[lo, hi]` by construction
 *  (place) — nothing leaves the board, nothing overlaps. */
const pack = (lanes: readonly Lane[], lo: number, hi: number): { tops: number[]; ts: number[] } => {
	const band = Math.max(0, hi - lo);
	const n = lanes.length;
	if (n === 0) return { tops: [], ts: [] };
	const ts: number[] = lanes.map((lane) => lane.natural.thickness);
	const gap = stackOf(ts, GAP) <= band ? GAP : 0;
	if (stackOf(ts, gap) > band) {
		const fitted = fitBand(ts, Math.max(0, band - gap * Math.max(0, n - 1)), 0);
		fitted.forEach((t, i) => {
			ts[i] = t;
		});
	}
	const desired = lanes.map((lane, i) => lane.natural.center - (ts[i] ?? 0) / 2);
	const tops = place(desired, ts, gap, lo, hi);
	return { tops, ts };
};
export { slotOf, pack };
export type { Lane, Slot };
