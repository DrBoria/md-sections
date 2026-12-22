// ── THE WORDS A LANE CAPTION USES ───────────────────────────────────────────
//
// A ribbon's caption is ONE WORD or TWO: what was compared, nothing more. How
// the comparison ended is drawn by the ribbon itself — its arc, its tone, its
// ends — and the caption never repeats it. A caption that is not fully
// identical keeps its share at the END of the caption (`call · 50%`); a piece
// that is identical carries no number at all.
//
// A word a reader sees lives here, never inline in a lane builder: the same
// phrase must read the same on every board the frame draws.

/** How a comparison ended for one lane. */
export type LaneState = "same" | "differs" | "oneSided";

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
}

export const LANE_WORDS: LaneWords = {
	same: "same",
	differs: "differs",
	oneSided: "one side only",
};

/** The separator between what was compared and its share. */
const SEPARATOR = " · ";

/** The caption a ribbon gets when it knows what it compared: the subject alone,
 *  one or two words — the word the comparison was OF. How it ended is the
 *  ribbon's own shape (its arc, its tone, its ends), never a word inside the
 *  caption: `captionOf` prints `what` alone and keeps its name and signature,
 *  so the state word it is called with never reaches the caption. */
export const captionOf = (what: string, _state: LaneState): string => what;

/**
 * The caption a ribbon gets when it KNOWS what it compared: the subject alone,
 * one or two words. No `↔`, no side values, no state word — the ribbon's own
 * shape says how it ended. A piece that is not fully identical keeps its share
 * at the END of the caption (`call · 50%`); a share of no share is never
 * printed, so an identical piece reads as its word alone.
 */
export const laneCaption = (
	what: string,
	_left: string,
	_right: string,
	_state: LaneState,
	share?: number,
): string => {
	const partial = share !== undefined && Number.isFinite(share) && share > 0 && share < 1;

	return partial ? `${what}${SEPARATOR}${Math.round(share * 100)}%` : what;
};

/**
 * The state of a compared piece, read from the share its analysis recorded: a
 * piece the run recorded no share for is an exact one and ended `same`.
 */
export const stateOfShare = (share: number | null | undefined): TwoSidedState =>
	share === null || share === undefined || share >= 1 ? "same" : "differs";

/** The caption of a numbered step: the sentence it is about and its kind. */
export const stepCaption = (text: string, kind: string): string => `${text}${SEPARATOR}${kind}`;

/**
 * The caption a lane gets: its own word when it has one, and `""` when it does
 * not — a lane with no name draws no caption at all. The caption is one or two
 * words of WHAT was compared; how it ended is the ribbon's own shape, never a
 * row list or a state word in the caption.
 */
export const laneCaptionOf = (
	label: string | null | undefined,
	_ends: readonly { column?: string; items: readonly unknown[] }[],
	_bothSides: TwoSidedState = "same",
): string => {
	const own = label?.trim() ?? "";

	return own;
};

/**
 * The middle column's reason for one comparison: the element names it compared
 * and, for a closeness match, the share (`pow↔pow`, `if→switch·80%`,
 * `result↔—`). Never numbers alone and never a bare rule word (§5.0).
 */
export const reasonOf = (
	leftName: string,
	rightName: string,
	state: "match" | "mismatch",
	x?: number,
): string => {
	const left = leftName.trim();
	const right = rightName.trim();
	if (left === "" && right === "") return "";
	if (state === "match" && x !== undefined && Number.isFinite(x) && x > 0 && x < 1) {
		const share = `${String(Math.round(x * 100))}%`;
		return left !== "" && right !== "" && left !== right
			? `${left}→${right}·${share}`
			: `${left === "" ? right : left}·${share}`;
	}

	return `${left === "" ? "—" : left}↔${right === "" ? "—" : right}`;
};

/** The reason of a lane whose state travels as its tone (`differs` = mismatch). */
export const reasonOfTone = (
	leftName: string,
	rightName: string,
	tone: string | undefined,
	x: number | undefined,
): string => reasonOf(leftName, rightName, tone === "differs" || tone === "diff" ? "mismatch" : "match", x);
