import { Chip } from "@md-code/components/chip";
import { Column } from "@md-code/components/containers";
import { MonoText } from "@md-code/components/mono-text";
import { Row } from "@md-code/components/row";
import { ScorePills } from "@md-code/components/score-pills";
import { SubtleText } from "@md-code/components/subtle-text";
import { TextLink } from "@md-code/components/text-link";
import { ContentCell } from "@md-code/components/table";
import { Highlighted } from "@md-code/components/typography";
import { buildHref } from "@md-code/sections/default/report/model/hash";
import { scorePillsOf } from "@md-code/sections/default/report/model/score";
import { confidenceOf } from "@md-code/sections/default/report/model/table";
import { entityId } from "@md-code/sections/default/report/model/entity";
import type { ReportFinding } from "@md-code/sections/default/report/model/types";
import { fixed, location } from "@md-code/utils/format";
import React from "react";

import { RowGroup } from "./styles";

// One row of the findings table: what the run concluded about a finding, the two
// names, the confidence, the per-group scores and the way in. The row owns no
// vocabulary — the status key every tone comes from is the report's.

/** A cluster names no left/right place of its own: its first member stands in. */
const representativeOf = (finding: ReportFinding) =>
	finding.left ?? (Array.isArray(finding.members) && finding.members.length > 0 ? finding.members[0] : null);

/** Why a row can be opened: a pair, a cluster pair, members, or two named sides. */
const viewable = (finding: ReportFinding): boolean =>
	Boolean(finding.hasPair || finding.pairId || finding.members?.length || finding.left || finding.right);

/** The link caption a row offers, by what it can open. */
const diffLabel = (finding: ReportFinding): string =>
	finding.pairId ? "open cluster pair →" : finding.hasPair ? "open diff →" : "open details →";

/** The comparison group that contributed most to the verdict, among the applied ones. */
const topSignalOf = (finding: ReportFinding): string | undefined => {
	let top: { key: string; score: number } | undefined;
	for (const signal of finding.decision?.signals ?? []) {
		if (!signal.applied) continue;
		if (top === undefined || signal.score > top.score) top = { key: signal.key, score: signal.score };
	}

	return top?.key;
};

export interface FindingsRowProps {
	finding: ReportFinding;
	/** A finding kind or signal key → a key of the nearest zone's status map. */
	statusOf: (key: string) => string | undefined;
	/** True when the run also emits cluster rows (a representative, weakest link). */
	clusters?: boolean;
}

/**
 * One finding, drawn in the table's six columns: the kind chips, the two names
 * with their paths, the confidence, the signal pills and the way into the pair.
 * The cells are the table's grid items; the box around them exists so the row
 * can be named and read as one node.
 */
export const FindingsRow = ({ finding, statusOf, clusters = false }: FindingsRowProps) => {
	const left = representativeOf(finding);
	const confidence = fixed(clusters ? confidenceOf(finding) : (finding.confidence ?? Number.NaN));
	const members = finding.members ?? [];

	return (
		<RowGroup
			data-testid="finding-row"
			data-finding-id={finding.id}
			data-a={entityId(finding.left)}
			data-b={entityId(finding.right)}
			data-kind={finding.kind ?? ""}
			data-tier={finding.tier ?? ""}
			data-confidence={confidence}
			data-top-signal={topSignalOf(finding)}
			data-group-id={finding.groupId}
			data-members={members.length > 0 ? members.length : undefined}
			data-pairs={finding.pairs}
			data-canonical={finding.kind === "group" && finding.left ? entityId(finding.left) : undefined}
		>
			<ContentCell data-testid="cell-kind">
				<Row>
					{finding.label ? (
						<Chip $status={statusOf(finding.kind ?? "")} $nowrap>
							{finding.label}
						</Chip>
					) : null}
					{finding.severityLabel ? (
						<Chip
							$status={statusOf(finding.severity ?? "")}
							$nowrap
							data-testid="severity-badge"
							data-tier={finding.tier ?? ""}
						>
							{finding.severityLabel}
						</Chip>
					) : null}
				</Row>
			</ContentCell>
			<ContentCell data-testid="cell-a">
				<Column>
					<Highlighted>{left?.name ?? "—"}</Highlighted>
					<MonoText $tone="faint" $size="small">
						{location(left)}
					</MonoText>
				</Column>
			</ContentCell>
			<ContentCell data-testid="cell-b">
				<Column>
					<Highlighted>{finding.right?.name ?? (finding.members ? `↔ ${finding.members.length} members` : "—")}</Highlighted>
					<MonoText $tone="faint" $size="small">
						{finding.right ? location(finding.right) : ""}
					</MonoText>
				</Column>
			</ContentCell>
			<ContentCell data-testid="cell-confidence">
				<Highlighted>{confidence}</Highlighted>
			</ContentCell>
			<ContentCell data-testid="cell-signals">
				<ScorePills items={scorePillsOf(finding, statusOf)} />
			</ContentCell>
			<ContentCell data-testid="cell-diff">
				{viewable(finding) ? (
					<TextLink href={buildHref("pair", { id: finding.pairId ?? finding.id })} $status="accent">
						{diffLabel(finding)}
					</TextLink>
				) : (
					<SubtleText>—</SubtleText>
				)}
			</ContentCell>
		</RowGroup>
	);
};
