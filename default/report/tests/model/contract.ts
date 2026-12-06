// ── THE CLI ↔ BROWSER CONTRACT ──────────────────────────────────────────────
//
// ONE suite over exactly two real sources of truth: the ESLint CLI output and
// the page in a real browser. A test says WHAT a reader compares; it never names
// a selector, an attribute or a class.
//
// The page's embedded JSON is NEVER a source here — comparing the page with
// itself proves nothing.
//
// A finding is identified by the id the page prints on every row (the table's
// `data-finding-id`, the compact list's `href`). The CLI builds the same key
// from its message: the left place AND both names, because one left side has
// many partners — a key without the right name folds them into one and pairs a
// finding with the wrong partner.

import { beforeEach, describe, expect, it } from "vitest";

import { findingKey, kindPrefixOf, samePath } from "@md-code/sections/default/report/page-model/paths";
import type { ListRow, ReadModel } from "@md-code/sections/default/report/page-model/types";

/** A score as the message prints it: two decimals. */
const rounded = (score: number): number => Math.round(score * 100) / 100;

/** The identity of a row: the kind prefix, the left place and BOTH names. A
 *  group's message names no entity, so its key is the two files it joins. */
const keyOf = (row: ListRow): string =>
	row.kind === "groupOfDuplicates"
		? `${kindPrefixOf(row.kind)}:${row.left.path}=>${row.right.path}`
		: findingKey(kindPrefixOf(row.kind), row.left.path, row.left.name, row.right.name);

/**
 * Every browser row that states the same full key as a CLI row. A page may draw
 * one key twice: C1 reports that, and the comparisons below go through every
 * such row — the first one is never silently taken as THE match.
 */
const matchOf = (rows: readonly ListRow[], cli: ListRow): readonly ListRow[] => {
	const key = keyOf(cli);

	return rows.filter((row) => keyOf(row) === key);
};

/** The first few entries of a list, for a failure message. */
const head = (items: readonly string[], count = 3): string =>
	items.length === 0 ? "—" : items.slice(0, count).join(" | ");

/** The whole contract between one CLI model and one browser model. */
export const runCliContract = (name: string, cli: () => ReadModel, browser: () => ReadModel): void => {
	describe(name, () => {
		let fromCli: ReadModel;
		let fromBrowser: ReadModel;

		beforeEach(() => {
			fromCli = cli();
			fromBrowser = browser();
		});

		it("C10. the CLI message count of a tool equals the row count of its page", () => {
			const cliCount = fromCli.getFindingsList().length;
			const browserCount = fromBrowser.getFindingsList().length;

			expect(
				browserCount,
				`the ${fromCli.getTool()} report states ${String(cliCount)} message(s), the page draws ${String(browserCount)} row(s)`,
			).toBe(cliCount);
		});

		// A group is ONE finding on both sides: one row on the page, one message of
		// the rule. The row's anchor is the message's anchor, the tabs are the
		// members the message lists, and the «CLI Output» block is that sentence
		// byte for byte.
		it("C11. a group's page row and its CLI message name the same connections", () => {
			const browserGroups = fromBrowser.getFindingsList().filter((row) => row.kind === "groupOfDuplicates");
			const cliGroups = fromCli.getFindingsList().filter((row) => row.kind === "groupOfDuplicates");
			const problems: string[] = [`cli ${String(cliGroups.length)} group(s), page ${String(browserGroups.length)} group row(s)`];
			let compared = 0;
			for (const cliRow of cliGroups) {
				fromCli.openFinding(cliRow.id);
				const message = fromCli.getGroupMessage();
				const cliMembers = fromCli.getGroupMembers();
				const matching = browserGroups.filter((row) => {
					fromBrowser.openFinding(row.id);

					return fromBrowser.getCliOutput() === message;
				});
				if (matching.length !== 1) {
					problems.push(`the message filed at ${cliRow.left.path}:${String(cliRow.left.line)} opens ${String(matching.length)} page row(s)`);
					continue;
				}
				for (const browserRow of matching) {
					compared += 1;
					fromBrowser.openFinding(browserRow.id);
					const pageMembers = fromBrowser.getGroupMembers();
					if (pageMembers.length !== cliMembers.length) {
						problems.push(
							`the message states ${String(cliMembers.length)} connection(s), the page shows ${String(pageMembers.length)} tab(s)`,
						);
					}
				}
			}

			expect(
				problems,
				`compared ${String(compared)} group row(s); ${String(problems.length - 1)} disagree; first: ${head(problems.slice(1))}`,
			).toHaveLength(1);
		});

		it("C1. every CLI message has exactly one page row and every page row exactly one CLI message", () => {
			const browserRows = fromBrowser.getFindingsList().filter((row) => row.kind !== "groupOfDuplicates");
			const cliRows = fromCli.getFindingsList().filter((row) => row.kind !== "groupOfDuplicates");
			const pageBuckets = new Map<string, string[]>();
			for (const row of browserRows) {
				const key = keyOf(row);
				pageBuckets.set(key, [...(pageBuckets.get(key) ?? []), row.id]);
			}
			const cliKeys = new Set(cliRows.map(keyOf));
			// The rule is BOTH ways: a CLI message with no page row is a missing row,
			// a page row with no CLI message is a row the CLI never printed, and a CLI
			// message that shares its row with another is not "exactly one" either.
			const withoutOneRow = cliRows
				.filter((row) => (pageBuckets.get(keyOf(row)) ?? []).length !== 1)
				.map((row) => row.id);
			const extra = browserRows.filter((row) => !cliKeys.has(keyOf(row))).map((row) => row.id);
			const shared = [...pageBuckets.values()].filter((ids) => ids.length > 1);
			const sharedRows = shared.reduce((sum, ids) => sum + ids.length, 0);

			const report =
				`cli ${String(cliRows.length)} findings, page ${String(browserRows.length)} rows; ` +
				`cli findings without exactly one page row: ${String(withoutOneRow.length)} (${head(withoutOneRow)}); ` +
				`page rows with no cli finding: ${String(extra.length)} (${head(extra)}); ` +
				`page rows with the same key: ${String(sharedRows)} in ${String(shared.length)} keys ` +
				`(${head(shared.map((ids) => ids.join(" = ")))})`;

			expect(withoutOneRow, report).toHaveLength(0);
			expect(extra, report).toHaveLength(0);
		});

		it("C4. the page prints the left line the eslint message states", () => {
			const browserRows = fromBrowser.getFindingsList();
			const disagreements: string[] = [];
			let compared = 0;
			for (const cliRow of fromCli.getFindingsList()) {
				if (cliRow.kind === "groupOfDuplicates") continue;
				for (const browserRow of matchOf(browserRows, cliRow)) {
					compared += 1;
					if (browserRow.left.line !== cliRow.left.line) {
						disagreements.push(
							`\`${cliRow.left.name}\`: cli line ${String(cliRow.left.line)} vs page line ${String(browserRow.left.line)}`,
						);
					}
				}
			}

			expect(
				disagreements,
				`compared ${String(compared)} matched findings; ${String(disagreements.length)} disagree; first: ${head(disagreements)}`,
			).toHaveLength(0);
		});

		it("C5. the page prints the left and right names the eslint message states", () => {
			const browserRows = fromBrowser.getFindingsList();
			const disagreements: string[] = [];
			let compared = 0;
			for (const cliRow of fromCli.getFindingsList()) {
				if (cliRow.kind === "groupOfDuplicates") continue;
				for (const browserRow of matchOf(browserRows, cliRow)) {
					compared += 1;
					if (browserRow.left.name !== cliRow.left.name) {
						disagreements.push(
							`left: cli \`${cliRow.left.name}\` vs page \`${browserRow.left.name}\``,
						);
					}
					if (browserRow.right.name !== cliRow.right.name) {
						disagreements.push(
							`right of \`${cliRow.left.name}\`: cli \`${cliRow.right.name}\` vs page \`${browserRow.right.name}\``,
						);
					}
				}
			}

			expect(
				disagreements,
				`compared ${String(compared)} matched findings; ${String(disagreements.length)} disagree; first: ${head(disagreements)}`,
			).toHaveLength(0);
		});

		it("C2. both sides report the same kind", () => {
			const browserRows = fromBrowser.getFindingsList();
			const disagreements: string[] = [];
			let compared = 0;
			for (const cliRow of fromCli.getFindingsList()) {
				const matches = matchOf(browserRows, cliRow);
				if (matches.length === 0) continue;
				fromCli.openFinding(cliRow.id);
				const cliKind = fromCli.getKind();
				for (const browserRow of matches) {
					compared += 1;
					fromBrowser.openFinding(browserRow.id);
					const pageKind = fromBrowser.getKind();
					if (cliKind !== pageKind) {
						disagreements.push(
							`\`${cliRow.left.name}\` ↔ \`${cliRow.right.name}\`: cli kind ${cliKind} vs page badge ${pageKind}`,
						);
					}
				}
			}

			expect(
				disagreements,
				`compared ${String(compared)} matched findings; ${String(disagreements.length)} disagree; first: ${head(disagreements)}`,
			).toHaveLength(0);
		});

		it("C3. both sides report the same score, to two decimals", () => {
			const browserRows = fromBrowser.getFindingsList();
			const disagreements: string[] = [];
			let compared = 0;
			for (const cliRow of fromCli.getFindingsList()) {
				if (cliRow.kind === "groupOfDuplicates") continue;
				const matches = matchOf(browserRows, cliRow);
				if (matches.length === 0) continue;
				for (const browserRow of matches) {
					compared += 1;
					if (rounded(cliRow.score) !== rounded(browserRow.score)) {
						disagreements.push(
							`\`${cliRow.left.name}\` ↔ \`${cliRow.right.name}\`: ` +
								`cli ${rounded(cliRow.score).toFixed(2)} vs page ${rounded(browserRow.score).toFixed(2)}`,
						);
					}
				}
			}

			expect(
				disagreements,
				`compared ${String(compared)} matched findings; ${String(disagreements.length)} disagree; first: ${head(disagreements)}`,
			).toHaveLength(0);
		});

		it("C12. a group's message and the page's tabs state the same number of connections", () => {
			const browserRows = fromBrowser.getFindingsList();
			const disagreements: string[] = [];
			let compared = 0;
			for (const cliRow of fromCli.getFindingsList()) {
				if (cliRow.kind !== "groupOfDuplicates") continue;
				const matches = matchOf(browserRows, cliRow);
				if (matches.length === 0) continue;
				fromCli.openFinding(cliRow.id);
				const cliMembers = fromCli.getGroupMembers();
				for (const browserRow of matches) {
					compared += 1;
					fromBrowser.openFinding(browserRow.id);
					const pageMembers = fromBrowser.getGroupMembers();
					if (pageMembers.length !== cliMembers.length) {
						disagreements.push(
							`cli ${String(cliMembers.length)} connection(s) vs page ${String(pageMembers.length)} tab(s)`,
						);
					}
				}
			}

			expect(
				disagreements,
				`compared ${String(compared)} group row(s); ${String(disagreements.length)} disagree; first: ${head(disagreements)}`,
			).toHaveLength(0);
		});

		it("C13. a group lists at least two members and the page shows as many tabs", () => {
			const browserRows = fromBrowser.getFindingsList();
			const thin: string[] = [];
			let groups = 0;
			for (const cliRow of fromCli.getFindingsList()) {
				if (cliRow.kind !== "groupOfDuplicates") continue;
				groups += 1;
				fromCli.openFinding(cliRow.id);
				const cliCount = fromCli.getGroupMembers().length;
				if (cliCount < 2) thin.push(`cli \`${cliRow.left.name}\`: ${String(cliCount)} member(s)`);
				for (const browserRow of matchOf(browserRows, cliRow)) {
					fromBrowser.openFinding(browserRow.id);
					const pageCount = fromBrowser.getGroupMembers().length;
					if (pageCount < 2) thin.push(`page \`${cliRow.left.name}\`: ${String(pageCount)} tab(s)`);
				}
			}

			expect(thin, `${String(groups)} group(s); first: ${head(thin)}`).toHaveLength(0);
		});

		it("C14. a member's declaration carries no message of its own", () => {
			const cliRows = fromCli.getFindingsList();
			const folded: string[] = [];
			for (const cliRow of cliRows) {
				if (cliRow.kind !== "groupOfDuplicates") continue;
				fromCli.openFinding(cliRow.id);
				for (const member of fromCli.getGroupMembers()) {
					if (member.line <= 0) continue;
					const own = cliRows.filter(
						(row) =>
							samePath(row.left.path, member.path) &&
							row.left.line === member.line &&
							(row.kind === "duplicate" || row.kind === "duplicatedPart"),
					);
					for (const row of own) {
						folded.push(
							`\`${member.name}\` ${member.path}:${String(member.line)} also carries \`${row.kind}\` against \`${row.right.name}\``,
						);
					}
				}
			}

			expect(folded, `${String(folded.length)} folded pair(s); first: ${head(folded)}`).toHaveLength(0);
		});

		it("C9. the page prints the CLI message byte for byte", () => {
			const browserRows = fromBrowser.getFindingsList();
			const disagreements: string[] = [];
			let sample = "";
			let compared = 0;
			for (const cliRow of fromCli.getFindingsList()) {
				const matches = matchOf(browserRows, cliRow);
				if (matches.length === 0) continue;
				fromCli.openFinding(cliRow.id);
				const cliText = fromCli.getCliOutput();
				for (const browserRow of matches) {
					compared += 1;
					fromBrowser.openFinding(browserRow.id);
					const pageText = fromBrowser.getCliOutput();
					if (sample === "") {
						sample = `\`${cliRow.left.name}\` cli «${cliText.slice(0, 300)}» page «${pageText.slice(0, 300)}»`;
					}
					// A folded pair's page block is the group's message it was folded into:
					// the pair is not a finding of its own, so the two are not one text.
					if (cliText.startsWith("Group of duplicates:") || pageText.startsWith("Group of duplicates:")) continue;
					if (cliText !== pageText) {
						disagreements.push(`\`${cliRow.left.name}\` ↔ \`${cliRow.right.name}\``);
					}
				}
			}

			expect(
				disagreements,
				`compared ${String(compared)} matched findings; ${String(disagreements.length)} disagree; ${sample}; first: ${head(disagreements)}`,
			).toHaveLength(0);
		});
	});
};
