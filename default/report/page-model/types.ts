// ── THE PAGE MODEL ──────────────────────────────────────────────────────────
//
// A declarative facade over one report page: a test says WHAT to do
// (`openFinding`, `selectDuplicateInGroup`, `switchTab`) and asks WHAT is on
// screen; every selector, class and attribute lives inside a driver.
//
// Exactly TWO models stay, and only two:
//
//   * the real ESLint CLI output (`cli-model`) — the ONLY source of
//     expectations;
//   * the page in a real browser — what a reader actually gets.
//
// Comparing the page with itself proves nothing, so the payload the page embeds
// is never a model of the page. A test written against this interface runs
// unchanged against both sides — and a disagreement between them IS the defect
// worth reporting.

/** One side of a pair as the page states it: a name and where it sits. */
export interface Side {
	readonly name: string;
	readonly path: string;
	readonly line: number;
}

/** One row of the findings list, as the user reads it. */
export interface ListRow {
	readonly id: string;
	readonly kind: string;
	readonly badge: string;
	readonly left: Side;
	readonly right: Side;
	readonly score: number;
}

/** One switchable side of an open group, in the order the tabs show it. */
export interface GroupMember {
	/** 1-based: the position the user sees on the tab. */
	readonly index: number;
	readonly name: string;
	readonly path: string;
	readonly line: number;
	readonly score: number;
}

/** Which side of the pair a question is about. */
export type PairSideName = "left" | "right";

/** One category of a uniqueness score, in the order the message prints it. */
export interface ScorePart {
	readonly id: string;
	readonly score: number;
}

/** One ESLint message, as `eslint --format json` writes it. */
export type EslintMessage = {
	ruleId?: string;
	severity: number;
	line: number;
	column: number;
	messageId?: string;
	message: string;
};

/** One file of an ESLint JSON report. */
export type EslintFile = {
	filePath: string;
	messages: readonly EslintMessage[];
};

/** The uniqueness tools whose reports the page models. */
export type ToolName = "entities-uniqueness" | "utils-uniqueness" | "component-uniqueness";

/**
 * What a read-only model can answer: everything a message itself carries.
 *
 * The CLI report knows each message and nothing else, so this is the subset a
 * CLI model answers honestly. The browser model answers it too, and the extra
 * screen state on top of it.
 */
export interface ReadModel {
	/** Open one finding by the id its findings-list row carries. */
	readonly openFinding: (id: string) => void;
	/** The rows the findings list SHOWS — a folded member is not a row. */
	readonly getFindingsList: () => readonly ListRow[];
	/** The badge of the open pair: `Group of duplicates`, `Duplicates`, `Partials`. */
	readonly getBadge: () => string;
	readonly getLeftSide: () => Side;
	readonly getRightSide: () => Side;
	/** The text of the page's «CLI Output» block for the open finding. */
	readonly getCliOutput: () => string;
	/**
	 * The eslint message of the open group, as the CLI states it; `""` for a
	 * plain pair. It is the group's own sentence — the anchor and every member.
	 */
	readonly getGroupMessage: () => string;
	/** The per-category numbers of the open finding's score. */
	readonly getScoreBreakdown: () => readonly ScorePart[];
	/** The finding's kind: `duplicate` or `duplicatedPart`. */
	readonly getKind: () => string;
	/**
	 * The OTHER members of the open group, in the order the message lists them;
	 * `[]` for a plain pair. The CLI answers from the message text, the page from
	 * its rendered tabs — so `eslint says X` and `the page shows X` is one compare.
	 */
	readonly getGroupMembers: () => readonly GroupMember[];
	/** The uniqueness tool the model reports. */
	readonly getTool: () => string;
}

/**
 * The page, as a test drives it.
 *
 * Every method is declarative: it names a thing the user would name (a finding,
 * a member position, a tab) and returns the data the user would read. No method
 * exposes a selector, an attribute or a CSS class.
 */
export interface PageModel extends ReadModel {
	/** Switch the open group's right side; `member` is 1-based, as the tabs read. */
	readonly selectDuplicateInGroup: (member: number) => void;
	/** Choose one of the pair's category tabs (`properties`, `signature`, …). */
	readonly switchTab: (tab: string) => void;
	/** The code lines the open pair prints on one side, as text. */
	readonly getDuplicatesList: (side: PairSideName) => readonly string[];
	readonly getActiveTab: () => string;
	/** The caption the group switcher prints above its member tabs. */
	readonly getSwitcherLabel: () => string;
	/** Every ribbon / lane caption on the page. */
	readonly getLaneText: () => readonly string[];
	/** Which element scrolls the findings list: `list` or `page`. */
	readonly getScrollOwner: () => string;
	/** The row the findings list marks as the open one. */
	readonly getSelectedRowId: () => string;
	/** The hash route the page is on. */
	readonly getLocation: () => string;
}
