// ── THE BROWSER MODEL ───────────────────────────────────────────────────────
//
// Answers the page model from the REAL page in a real browser: every getter
// returns what the last read found in the rendered DOM, and every action drives
// the page the way a reader does — a row is clicked, a member tab is clicked, a
// category tab is clicked. The JSON payload the page embeds is never consulted.
//
// The `PageModel` interface is synchronous and a browser is not, so the page
// lives in a worker thread and `PageLink` is the blocking port to it. The
// driver on the other end (`browser-driver.mjs`) owns every selector, attribute
// and text offset; this file only names the page model's questions.

import type { GroupMember, ListRow, PageModel, PairSideName, ScorePart, Side } from "./types";

/** One whole read of the page: what the model answers until the next action. */
export interface PageState {
	readonly tool: string;
	readonly location: string;
	readonly rows: readonly ListRow[];
	readonly badge: string;
	readonly kind: string;
	readonly left: Side;
	readonly right: Side;
	readonly cli: string;
	readonly breakdown: readonly ScorePart[];
	readonly members: readonly GroupMember[];
	readonly switcherLabel: string;
	readonly lanes: readonly string[];
	readonly activeTab: string;
	readonly selectedRowId: string;
	readonly scrollOwner: string;
	readonly duplicates: Readonly<Record<PairSideName, readonly string[]>>;
}

/**
 * The blocking channel to the page.
 *
 * `ask` performs one command in the browser and answers with the whole page
 * state afterwards; it returns only once the browser has answered.
 */
export interface PageLink {
	readonly ask: (command: string, arg?: string | number) => PageState;
}

/** The browser model: the page model plus a way to re-read after a reload. */
export interface BrowserModel extends PageModel {
	/** Re-read the page after something changed it behind the model's back. */
	readonly invalidate: () => void;
}

/**
 * The page model over a page in a real browser.
 *
 * Actions are synchronous — the link blocks the caller while the browser does
 * the work — so the model can be driven exactly like the CLI model.
 */
export const createBrowserModel = (link: PageLink): BrowserModel => {
	let state: PageState = link.ask("read");

	return {
		invalidate: () => {
			state = link.ask("read");
		},
		openFinding: (id) => {
			state = link.ask("open", id);
		},
		getFindingsList: () => state.rows,
		getBadge: () => state.badge,
		getLeftSide: () => state.left,
		getRightSide: () => state.right,
		getCliOutput: () => state.cli,
		getGroupMessage: () => (state.kind === "groupOfDuplicates" ? state.cli : ""),
		getScoreBreakdown: () => state.breakdown,
		getKind: () => state.kind,
		getTool: () => state.tool,
		getGroupMembers: () => state.members,
		selectDuplicateInGroup: (member) => {
			state = link.ask("select", member);
		},
		switchTab: (tab) => {
			state = link.ask("tab", tab);
		},
		getDuplicatesList: (side) => state.duplicates[side],
		getActiveTab: () => state.activeTab,
		getSwitcherLabel: () => state.switcherLabel,
		getLaneText: () => state.lanes,
		getScrollOwner: () => state.scrollOwner,
		getSelectedRowId: () => state.selectedRowId,
		getLocation: () => state.location,
	};
};
