// ── THE BADGES A FINDING ROW SHOWS ──────────────────────────────────────────
//
// A pair finding is one kind with one label. A group finding spans several
// kinds, and a row must badge EVERY one with its whole label — never the first
// word of a longer name. The rule lives here so the table and the pair list
// cannot drift, and the pair screen can ask the same question.

import type { ReportFinding, ReportMember } from "./types";

/** One whole label a row badges. */
export interface FindingKindBadge {
	id: string;
	label: string;
}

/** The badges a row shows, each a WHOLE label, in the payload's order. */
export const kindsOf = (finding: ReportFinding): readonly FindingKindBadge[] => {
	if (finding.kinds !== undefined && finding.kinds.length > 0) return finding.kinds;

	return finding.label === undefined ? [] : [{ id: finding.kind ?? "", label: finding.label }];
};

/** The members of a group that can be opened as their own pair. */
export const switchableMembersOf = (finding: ReportFinding): readonly (ReportMember & { id: string })[] =>
	(finding.members ?? []).filter((member): member is ReportMember & { id: string } => typeof member.id === "string");

/** Whether a finding heads a group with more than one openable member. */
export const anchorsGroup = (finding: ReportFinding): boolean => switchableMembersOf(finding).length > 1;
