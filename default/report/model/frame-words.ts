// ── THE WORDS THE FRAME ITSELF SAYS ─────────────────────────────────────────
//
// A word the frame says on every report — not a datum of the run — lives here,
// so the page, its screens and both page-model drivers read ONE spelling. A word
// a reader sees never lives inline in JSX and never in a test.

/** The frame's own words, read by the page and by the page model. */
export const FRAME_WORDS = {
	/**
	 * The caption over a group's member switches: which side of the pair the
	 * switches replace. The run's payload carries no such caption — the wording is
	 * the page's, not the report's.
	 */
	otherMembers: "other",
} as const;
