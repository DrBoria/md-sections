// ── THE WORDS A LANE CAPTION USES ───────────────────────────────────────────
//
// A ribbon's caption names WHAT was compared and HOW IT ENDED, in words: both
// sides agree, they differ, one side only carries the piece, or neither does. No
// caption prints a share — the frame states a state, never a number with a sign.
//
// A word a reader sees lives here, never inline in a lane builder: the same
// phrase must read the same on every board the frame draws.

/** How a comparison ended for one lane. */
export type LaneState = "same" | "differs" | "oneSided" | "nothing";

/** The state a lane whose two sides are both filled can end in. */
export type TwoSidedState = Extract<LaneState, "same" | "differs">;

/** The frame's words for each state a lane can end in. */
export interface LaneWords {
	/** Both sides carry the piece, and they agree. */
	same: string;
	/** Both sides carry the piece, and they differ. */
	differs: string;
	/** Only one side carries the piece. */
	oneSided: string;
	/** Neither side carries the piece; the lane says so instead of drawing. */
	nothing: string;
}

export const LANE_WORDS: LaneWords = {
	same: "same",
	differs: "differs",
	oneSided: "one side only",
	nothing: "nothing on either side",
};

/** The separator between what was compared and how it ended. */
const SEPARATOR = " · ";

/** `form · differs` — what was compared, then the state it ended in. */
export const captionOf = (what: string, state: LaneState): string =>
	what === "" ? LANE_WORDS[state] : `${what}${SEPARATOR}${LANE_WORDS[state]}`;

/**
 * The state of a compared piece, read from the share its analysis recorded: a
 * piece the run recorded no share for is an exact one and ended `same`.
 */
export const stateOfShare = (share: number | null | undefined): TwoSidedState =>
	share === null || share === undefined || share >= 1 ? "same" : "differs";

/** The caption of a numbered step: the sentence it is about and its kind. */
export const stepCaption = (text: string, kind: string): string => `${text}${SEPARATOR}${kind}`;

/**
 * The caption a lane gets: its own label when it has one, else the frame's words
 * for how its ends ended — `bothSides` when two ends are filled, one side only
 * when one is, nothing when none is.
 */
export const laneCaptionOf = (
	label: string | null | undefined,
	ends: readonly { items: readonly unknown[] }[],
	bothSides: TwoSidedState = "same",
): string => {
	const own = label?.trim() ?? "";
	if (own !== "") return own;

	const filled = ends.filter((end) => end.items.length > 0).length;
	if (filled === 0) return LANE_WORDS.nothing;

	return filled === 1 ? LANE_WORDS.oneSided : LANE_WORDS[bothSides];
};
