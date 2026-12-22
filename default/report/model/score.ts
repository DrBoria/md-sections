// The score panel and the score pills are COMPONENTS: they take values, captions
// and status keys. The document stores a decision with its own field names. This
// module is the one place the two meet — it turns payload fields into props and
// owns the few words the report puts around a number, so no component reads a
// report field and no view formats a number a component already formats.

import type { ScoreFact, ScoreNote, ScorePanelProps, ScorePart } from "@md-code/components/score-panel";
import type { ScorePill } from "@md-code/components/score-pills";
import { fixed } from "@md-code/utils/format";

import type {
	ReportData,
	ReportDecision,
	ReportEngineDecision,
	ReportFinding,
} from "@md-code/sections/default/report/model/types";

/** A finding kind, a severity, a signal key or a note tone → a status key. */
type StatusOf = (key: string) => string | undefined;

/** What the report says above a finding's score. */
const HEADING = "Why this verdict";

/** What the panel's number is a reading of. */
const VALUE_LABEL = "score";

/** The mark the suggested action opens with. */
const ACTION_MARK = "Fix.";

/** The payload's parts as the panel's rows, in the order the run scored them. */
const partsOf = (decision: ReportDecision, statusOf: StatusOf): ScorePart[] => {
	const parts: ScorePart[] = [];
	for (const signal of decision.signals ?? []) {
		const facts: ScoreFact[] = [];
		for (const item of signal.evidence ?? []) {
			facts.push({ key: item.key ?? "", label: item.label ?? "", value: item.value ?? "" });
		}

		parts.push({
			key: signal.key,
			label: signal.label,
			status: statusOf(signal.key),
			short: signal.short,
			note: signal.what,
			score: signal.score,
			weight: signal.weight,
			contribution: signal.contribution,
			applied: signal.applied,
			facts,
		});
	}

	return parts;
};

/** The payload's sentences as the panel's notes, each in its own tone's ink. */
const notesOf = (decision: ReportDecision, statusOf: StatusOf): ScoreNote[] => {
	const notes: ScoreNote[] = [];
	for (const line of decision.why ?? []) {
		notes.push({ text: line.text, status: statusOf(line.tone ?? "") });
	}

	return notes;
};

/** The payload's threshold as the panel prints it: `threshold ≥ value`, and no
 * row at all when the decision carries none. */
const thresholdsOf = (decision: ReportDecision): ScorePanelProps["thresholds"] =>
	typeof decision.threshold === "number" && Number.isFinite(decision.threshold)
		? [{ label: "threshold", value: decision.threshold }]
		: [];

/**
 * One finding's decision as the panel's props, or `null` when the run scored
 * none — the value, its caption, the parts behind it, the notes that explain it,
 * the threshold it is read against and what to do about it.
 */
export const scorePanelOf = (finding: ReportFinding, statusOf: StatusOf): ScorePanelProps | null => {
	const decision = finding.decision;
	if (!decision) return null;

	return {
		heading: HEADING,
		status: statusOf(finding.kind ?? ""),
		value: decision.score ?? Number.NaN,
		valueLabel: VALUE_LABEL,
		thresholds: thresholdsOf(decision),
		parts: partsOf(decision, statusOf),
		notes: notesOf(decision, statusOf),
		action: finding.fix?.text ? { mark: ACTION_MARK, text: finding.fix.text } : null,
	};
};

/** One finding's parts as table pills: a short label, the value and the hover text. */
export const scorePillsOf = (finding: ReportFinding, statusOf: StatusOf): readonly ScorePill[] => {
	const pills: ScorePill[] = [];
	for (const signal of finding.decision?.signals ?? []) {
		pills.push({
			key: signal.key,
			label: signal.short ?? signal.label,
			value: signal.score,
			status: statusOf(signal.key),
			title: `${signal.label} ${fixed(signal.score)} · weight ${signal.weight}`,
			weight: signal.weight,
			contribution: signal.contribution,
			applied: signal.applied,
		});
	}

	return pills;
};

/**
 * The engine decision the pair page must print: the one stored under the pair's
 * own id. A group row points at the pair of its representative member (`pairId`),
 * so the verdict follows the pair actually drawn, not the row that linked here.
 */
export const pairDecisionOf = (
	data: ReportData,
	id: string | undefined,
): ReportEngineDecision | undefined => {
	if (id === undefined) return undefined;
	const row = data.findings.find((finding) => finding.id === id);

	return data.decisions?.[row?.pairId ?? id];
};
