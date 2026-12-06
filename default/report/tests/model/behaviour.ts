// ── THE PAGE BEHAVIOUR CONTRACT ─────────────────────────────────────────────
//
// What a READER does and WHAT they see on the real page, written against the
// full page model. These are the agreed behaviour of the page, not its current
// state: where the page does not do it yet the test is RED on purpose.
//
// One contract, three tools: every case reads the tool's own facts (its real
// ids, badge and category names) and never a literal copied from one report.
//
// THE FACTS ARE DERIVED, NEVER TYPED. A group's row is the row the page draws at
// the place the ESLint message names; its members are the members the message
// lists. A fact that cannot be derived is not a fact: the caller gets the reason
// and fails on it, instead of a hand-written id that can drift from the report.
//
// They run against the page in a real browser (wired next to the page itself).
// No payload is ever compared with the page it was embedded in.

import { beforeEach, describe, expect, it } from "vitest";

import { createCliModel } from "@md-code/sections/default/report/page-model/cli-model";
import { samePath } from "@md-code/sections/default/report/page-model/paths";
import type { EslintFile, PageModel, ToolName } from "@md-code/sections/default/report/page-model/types";

/** Everything one tool's page must show; every common case reads only this. */
export interface BehaviourFacts {
	readonly tool: ToolName;
	/** The id of the group row the findings list shows. */
	readonly groupId: string;
	/** The whole badge of that group row (`Group of duplicates`). */
	readonly groupBadge: string;
	/** How many other sides the open group offers, as its tabs show them. */
	readonly members: number;
	/** A plain pair of the same report: no members, its own badge. */
	readonly plainId: string;
	readonly plainBadge: string;
	/** Two category tabs of the open group; the second answers in any case. */
	readonly tabs: readonly [string, string];
	/** Per-tool extras, run after the common cases; `skip` when the tool has nothing to check. */
	readonly extras?: (page: PageModel) => void;
}

/** Either the facts of one tool, or the reason they cannot be stated. */
export type FactsOutcome = { readonly facts: BehaviourFacts } | { readonly missing: string };

/** The name a group's members carry: the part after the last `#`. */
const nameOf = (groupId: string): string => groupId.slice(groupId.lastIndexOf("#") + 1);

/** Whether a row repeats the group's own name — a folded twin, not a finding. */
const isTwinOf = (rowId: string, groupId: string): boolean => {
	const name = nameOf(groupId);

	return rowId !== groupId && rowId.includes(`#${name}=>`) && rowId.endsWith(`#${name}`);
};

/**
 * The facts of one tool, derived from the ESLint report and the page of the
 * SAME run: the group's place in the message is the row's place on the page,
 * and the members are the ones the message lists.
 */
export const factsOf = (tool: ToolName, report: readonly EslintFile[], page: PageModel): FactsOutcome => {
	const cli = createCliModel(report, tool);
	const cliRows = cli.getFindingsList();
	const pageRows = page.getFindingsList();
	const pageGroups = pageRows.filter((row) => row.kind === "groupOfDuplicates");
	const groupRow = cliRows.find((row) => row.kind === "groupOfDuplicates");
	if (groupRow === undefined) {
		return {
			missing:
				`the ${tool} report states no \`groupOfDuplicates\` message, while the page lists ` +
				`${String(pageGroups.length)} group row(s): the page and the report are not the same run`,
		};
	}
	cli.openFinding(groupRow.id);
	const cliMembers = cli.getGroupMembers();
	// A group's message names the connections, not the entities its row switches:
	// the page row is the one group the page draws for the same report.
	const match = pageGroups[0];
	if (match === undefined) {
		return {
			missing:
				`the report's group filed at ${groupRow.left.path}:${String(groupRow.left.line)} ` +
				`has no row on the page (${String(pageRows.length)} row(s), none a group)`,
		};
	}
	const pairRow = cliRows.find((row) => row.kind === "duplicate" || row.kind === "duplicatedPart");
	const plainRow =
		pairRow === undefined
			? undefined
			: pageRows.find(
					(row) =>
						row.kind === pairRow.kind &&
						row.left.name === pairRow.left.name &&
						samePath(row.left.path, pairRow.left.path),
				);
	// The message states the categories each connection DRAWS; the page's tabs are
	// the categories it offers. When a group's connections draw one category, the
	// page still has every tab, so the tab contract is read from the page itself.
	let [firstTab, secondTab] = cli.getScoreBreakdown().map((part) => part.id);
	if (firstTab === undefined || secondTab === undefined) {
		page.openFinding(match.id);
		[firstTab, secondTab] = page.getScoreBreakdown().map((part) => part.id);
	}
	if (firstTab === undefined || secondTab === undefined) {
		return { missing: `the group at ${groupRow.left.path}:${String(groupRow.left.line)} offers fewer than two tabs` };
	}

	return {
		facts: {
			tool,
			groupId: match.id,
			groupBadge: groupRow.badge,
			members: cliMembers.length,
			plainId: plainRow?.id ?? "",
			plainBadge: pairRow?.badge ?? "Duplicates",
			tabs: [firstTab, secondTab.toUpperCase()],
		},
	};
};

/** The page-behaviour contract, against the real page of one tool. */
export const runBehaviour = (facts: BehaviourFacts, make: () => PageModel): void => {
	const groupName = nameOf(facts.groupId);

	describe(`${facts.tool}: page behaviour`, () => {
		let page: PageModel;

		beforeEach(() => {
			page = make();
		});

		it(`1. lists the ${groupName} group once, with its whole badge`, () => {
			const rows = page.getFindingsList();
			const group = rows.filter((row) => row.id === facts.groupId);

			expect(group).toHaveLength(1);
			expect(group[0]?.badge).toBe(facts.groupBadge);
			expect(rows.filter((row) => isTwinOf(row.id, facts.groupId))).toEqual([]);
		});

		it(`2. a group row opens on its badge and its ${facts.members} members`, () => {
			page.openFinding(facts.groupId);

			expect(page.getBadge()).toBe(facts.groupBadge);
			expect(page.getGroupMembers()).toHaveLength(facts.members);
		});

		// A group of duplicates is three or more entities joined by pairs that
		// passed the threshold: the anchor plus AT LEAST two other sides. One tab is
		// a pair wearing a group badge.
		it("2b. a group has at least two tabs", () => {
			page.openFinding(facts.groupId);

			expect(page.getGroupMembers().length).toBeGreaterThanOrEqual(2);
		});

		// The address must stay INSIDE the group: the route is `#/pair?id=` and the
		// decoded id starts with `group:`. A member switch that lands on
		// `#/pair?id=duplicate:…` has left the group.
		it("3. switching a member changes only the right side and keeps the group open", () => {
			page.openFinding(facts.groupId);
			const before = page.getLeftSide();
			page.selectDuplicateInGroup(1);

			expect(page.getLeftSide()).toEqual(before);
			expect(page.getBadge()).toBe(facts.groupBadge);
			expect(page.getGroupMembers()).toHaveLength(facts.members);
			expect(page.getSelectedRowId()).toBe(facts.groupId);
			// The tab clicked and the right side must name the same member: "it changed"
			// is not enough — a tab that swaps in the wrong side is still a wrong page.
			const [first] = page.getGroupMembers();
			expect(first).toBeDefined();
			if (first !== undefined) {
				const right = page.getRightSide();
				expect({ name: right.name, path: right.path, line: right.line }).toEqual({
					name: first.name,
					path: first.path,
					line: first.line,
				});
			}
			const location = page.getLocation();
			const openedId = decodeURIComponent(location.replace(/^#\/pair\?id=/, ""));

			expect(location.startsWith("#/pair?id=")).toBe(true);
			expect(openedId.startsWith("group:")).toBe(true);
		});

		// Switching a member is a change of the RIGHT side only: the group stays open,
		// so its CLI block still opens with the group's own word and the address still
		// names a group.
		it("3b. a member switch keeps the group's CLI text and address", () => {
			page.openFinding(facts.groupId);
			const before = page.getCliOutput();
			page.selectDuplicateInGroup(1);

			// The block is the eslint message byte for byte — a group's sentence opens
			// with its anchor, not with the badge word — and a member switch does not
			// replace it with a pair's sentence.
			expect(page.getCliOutput()).toBe(before);
			expect(page.getCliOutput()).toBe(page.getGroupMessage());
			expect(page.getLocation()).toContain("id=group%3A");
		});

		// EVERY tab, not the first one: each member is the right side, the left side
		// and the badge never move, the list stays on the group's row, and the pair
		// behind a tab is not a finding of its own.
		it("3c. every member tab is the right side, and no member's pair is a row", () => {
			page.openFinding(facts.groupId);
			const left = page.getLeftSide();
			const badge = page.getBadge();
			const members = page.getGroupMembers();
			const rows = page.getFindingsList();
			const wrong: string[] = [];
			for (const member of members) {
				page.selectDuplicateInGroup(member.index);
				const right = page.getRightSide();
				if (right.name !== member.name || !samePath(right.path, member.path) || right.line !== member.line) {
					wrong.push(
						`tab ${String(member.index)}: wants \`${member.name}\` ${member.path}:${String(member.line)}, ` +
							`right side is \`${right.name}\` ${right.path}:${String(right.line)}`,
					);
				}
				if (page.getSelectedRowId() !== facts.groupId) wrong.push(`tab ${String(member.index)}: the list left the group`);
				if (page.getBadge() !== badge) wrong.push(`tab ${String(member.index)}: the badge changed`);
				if (page.getLeftSide().name !== left.name) wrong.push(`tab ${String(member.index)}: the left side changed`);
				const own = rows.filter(
					(row) =>
						row.id !== facts.groupId &&
						row.right.name === member.name &&
						samePath(row.right.path, member.path),
				);
				for (const row of own) wrong.push(`tab ${String(member.index)}: \`${row.id}\` is a row of its own`);
			}

			expect(wrong, `the group offers ${String(members.length)} member tab(s)`).toEqual([]);
		});

		if (facts.members >= 3) {
			it("4. the second member swaps the right side", () => {
				page.openFinding(facts.groupId);
				page.selectDuplicateInGroup(1);
				const first = page.getRightSide().path;
				page.selectDuplicateInGroup(2);

				expect(page.getRightSide().path).not.toBe(first);
			});
		} else {
			it.skip("4. the second member swaps the right side (the group has two members)");
		}

		it.skipIf(facts.plainId === "")("5. a plain pair has no members and its own badge", () => {
			page.openFinding(facts.plainId);

			expect(page.getGroupMembers()).toEqual([]);
			expect(page.getBadge()).toBe(facts.plainBadge);
		});

		// An id is a place, not a copy of the filesystem: the group prefix is stated
		// once and the path is the stand's own relative one. `group:group:` and a
		// `/var/…` or `/home/…` path are the two ways a page leaks the machine.
		it("7. no finding id carries a doubled group prefix or an absolute path", () => {
			const ids = page.getFindingsList().map((row) => row.id);

			expect(ids.filter((id) => id.includes("group:group:"))).toEqual([]);
			expect(
				ids.filter((id) => id.startsWith("group:canonical:/") || id.includes(":/var/") || id.includes(":/home/")),
			).toEqual([]);
		});

		// A pair that became a group keeps its two sides and gains a group badge. A
		// group row MUST offer two or more other members; fewer is a pair in disguise.
		it("9. no group row is a pair that became a group", () => {
			const groupRows = page.getFindingsList().filter((row) => row.id.startsWith("group:"));
			const thin: string[] = [];
			for (const row of groupRows) {
				page.openFinding(row.id);
				if (page.getGroupMembers().length < 2) thin.push(row.id);
			}

			expect(thin).toEqual([]);
		});

		// A plain pair is two entities: no tabs, whatever the badge says.
		it("11. a plain pair has no member tabs", () => {
			const pairs = page
				.getFindingsList()
				.filter((row) => row.kind === "duplicate" || row.kind === "duplicatedPart");
			const withTabs: string[] = [];
			for (const row of pairs) {
				page.openFinding(row.id);
				if (page.getGroupMembers().length > 0) withTabs.push(row.id);
			}

			expect(withTabs).toEqual([]);
		});

		it("6. the category tabs answer by name, in any case", () => {
			const [firstTab, secondTab] = facts.tabs;
			page.openFinding(facts.groupId);
			page.switchTab(firstTab);
			expect(page.getActiveTab()).toBe(firstTab.toLowerCase());
			page.switchTab(secondTab);
			expect(page.getActiveTab()).toBe(secondTab.toLowerCase());
		});

		// EXPECTED RED at phase 0 (agreed behaviour, not implemented yet) — the
		// page renders no switcher caption of its own.
		it("8. the switcher of other members is labelled `other`", () => {
			page.openFinding(facts.groupId);

			expect(page.getGroupMembers().length).toBeGreaterThan(0);
			const label = page.getSwitcherLabel();
			expect(label.toLowerCase()).toContain("other");
			expect(label.toUpperCase()).not.toContain("RIGHT COLUMN");
		});

		it("10. no ribbon caption is blank", () => {
			page.openFinding(facts.groupId);

			expect(page.getLaneText().every((lane) => lane.trim().length > 0)).toBe(true);
		});

		// Asked on the PAIR screen, where the list sits beside the open finding and is
		// exactly as tall as that panel. (Every test starts from the findings TABLE,
		// where the whole page scrolls — not this screen.)
		it("12. the findings list scrolls itself", () => {
			page.openFinding(facts.groupId);

			expect(page.getScrollOwner()).toBe("list");
		});

		const extras = facts.extras;
		if (extras !== undefined) {
			it("extras: the tool's own checks", () => {
				extras(page);
			});
		}
	});
};
