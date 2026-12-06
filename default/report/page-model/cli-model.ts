// ── THE CLI MODEL ───────────────────────────────────────────────────────────
//
// Answers the read model from the real ESLint JSON report — the only source of
// expectations the report page has. One row per message of the requested tool;
// everything a row states (name, place, kind, score, the message text) comes
// from that message and from nowhere else.
//
// The CLI knows what a message carries and nothing more: a right-hand path, the
// open group, tabs and ribbons are screen state, so this model does not pretend
// to answer them (`ReadModel`, not `PageModel`).

import { parseGroupMessage, parseMessage } from "./cli-message";
import { NO_NUMBER, relativeToRoot } from "./paths";
import type { EslintFile, EslintMessage, GroupMember, ListRow, ReadModel, ScorePart, ToolName } from "./types";

/** The rule-id prefix each tool publishes under. */
const PREFIX_OF: Readonly<Record<ToolName, string>> = {
	"entities-uniqueness": "entities",
	"utils-uniqueness": "utils",
	"component-uniqueness": "components",
};

/** The badge a finding's kind prints in the findings list. */
const BADGE_OF: Readonly<Record<string, string>> = {
	duplicate: "Duplicates",
	duplicatedPart: "Partials",
	groupOfDuplicates: "Group of duplicates",
};

/** The rule id one tool reports under. */
export const ruleIdOf = (tool: ToolName): string => `md-code-${PREFIX_OF[tool]}/${tool}`;

/** One message, already taken apart, with the row the list draws for it. */
interface Finding {
	readonly row: ListRow;
	readonly breakdown: readonly ScorePart[];
	/** Every other member a group's message lists, in message order; `[]` for a pair. */
	readonly members: readonly GroupMember[];
	readonly text: string;
	/** The report's own absolute path, kept where a test needs it. */
	readonly sourcePath: string;
}

/** The kind a message states: the rule's own id, else the sentence's shape. */
const kindOf = (message: EslintMessage, parsedKind: string): string => message.messageId ?? parsedKind;

/** One GROUP message as the model holds it: the anchor on the left, its first member on the right. */
const groupFindingOf = (file: EslintFile, message: EslintMessage, id: string): Finding | null => {
	const group = parseGroupMessage(message.message, { path: file.filePath, line: message.line });
	const [first] = group?.members ?? [];
	if (group === null || group === undefined || first === undefined) return null;

	return {
		row: {
			id,
			kind: group.kind,
			badge: BADGE_OF[group.kind] ?? "",
			left: {
				name: group.anchor.name,
				path: relativeToRoot(group.anchor.path),
				line: group.anchor.line,
			},
			right: { name: first.name, path: relativeToRoot(first.path), line: first.line },
			// A group prints the weakest pair of the group, not a score of its own.
			score: group.score,
		},
		breakdown: group.breakdown,
		// The message names the members and places them; nothing here re-derives them.
		members: group.members.map((member, at) => ({
			index: at + 1,
			name: member.name,
			path: relativeToRoot(member.path),
			line: member.line,
			score: NO_NUMBER,
		})),
		text: message.message,
		sourcePath: file.filePath,
	};
};

/** One message of the report as the model holds it. */
const findingOf = (file: EslintFile, message: EslintMessage, id: string, tool: ToolName): Finding => {
	const parsed = parseMessage(message.message);
	if (parsed === null) {
		const group = groupFindingOf(file, message, id);
		if (group !== null) return group;
		throw new Error(`unparsed ${ruleIdOf(tool)} message at ${file.filePath}:${String(message.line)}`);
	}
	const kind = kindOf(message, parsed.kind);

	return {
		row: {
			id,
			kind,
			badge: BADGE_OF[kind] ?? "",
			// The page prints a path relative to the stand root; the row says the same.
			left: { name: parsed.left, path: relativeToRoot(file.filePath), line: message.line },
			// A message names the right side but never places it.
			right: { name: parsed.right, path: "", line: 0 },
			score: parsed.score,
		},
		breakdown: parsed.breakdown,
		members: [],
		text: message.message,
		sourcePath: file.filePath,
	};
};

/** The read model over one ESLint JSON report, for one tool. */
export const createCliModel = (report: readonly EslintFile[], tool: ToolName): ReadModel => {
	const ruleId = ruleIdOf(tool);
	const findings: Finding[] = [];
	for (const file of report) {
		for (const message of file.messages) {
			if (message.ruleId !== ruleId) continue;
			findings.push(findingOf(file, message, `${tool}:${String(findings.length)}`, tool));
		}
	}
	const byId = new Map(findings.map((finding) => [finding.row.id, finding]));
	let open: Finding | undefined;

	const opened = (): Finding => {
		if (open === undefined) {
			throw new Error(`no ${tool} finding is open (${String(findings.length)} offered)`);
		}

		return open;
	};

	return {
		openFinding: (id) => {
			const finding = byId.get(id);
			if (finding === undefined) throw new Error(`no ${tool} finding with id ${id}`);
			open = finding;
		},
		getFindingsList: () => findings.map((finding) => finding.row),
		getBadge: () => opened().row.badge,
		getLeftSide: () => opened().row.left,
		getRightSide: () => opened().row.right,
		getCliOutput: () => opened().text,
		getGroupMessage: () => (opened().row.kind === "groupOfDuplicates" ? opened().text : ""),
		getScoreBreakdown: () => opened().breakdown,
		getKind: () => opened().row.kind,
		getGroupMembers: () => opened().members,
		getTool: () => tool,
	};
};
