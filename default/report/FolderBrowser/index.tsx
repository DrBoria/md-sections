import { SubtleText } from "@md-code/components/subtle-text";
import { FolderStructure } from "@md-code/sections/default/data-display/FolderStructure/index";
import { ActionNote } from "@md-code/sections/default/report/Action/index";
import { HeadLine, Message, OpenLink } from "@md-code/sections/default/report/Detail/index";
import { Chip } from "@md-code/components/chip";
import { fixed, location } from "@md-code/utils/format";
import React from "react";
import { ThemeProvider, useTheme } from "styled-components";

import { ScorePanel } from "@md-code/components/score-panel";
import { RowConf, RowLoc } from "./styles";
import { reportPanelTheme } from "@md-code/styles/themes";
import { PairPane } from "@md-code/sections/default/report/PairBrowser/pane/index";
import { buildHref } from "@md-code/sections/default/report/model/hash";
import { scorePanelOf } from "@md-code/sections/default/report/model/score";
import type { FolderNode } from "@md-code/sections/default/data-display/FolderStructure/types";
import { entityId } from "@md-code/sections/default/report/model/entity";
import type { ReportFinding, ReportPair } from "@md-code/sections/default/report/model/types";
import type { ReportScreenProps } from "@md-code/sections/default/report/model/screen";

// The report BY FOLDER — a thin wrapper around `@md-code/sections/folder-structure`.
//
// Everything this screen used to own (the two-pane layout, the filter, the
// collapsible tree, the bounded findings list, the detail panel frame) is the
// section's now. What stays here is the REPORT's vocabulary:
//
//   * the counts — which kinds the tree badges, and which status key paints each;
//   * one finding row (its names, its confidence, its `path:line`);
//   * the detail body — this report's diff preview / decision strip;
//   * the router — `buildHref` and the pair deep link.
//
// The section draws the panels; the zone theme is installed once, above it.

/** The count kinds the tree shows, in order, and the status key each is painted with. */
const COUNT_KINDS = [
	{ key: "duplicate", label: "dup", tone: "danger" },
	{ key: "similar", label: "sim", tone: "warn" },
	{ key: "part", label: "part", tone: "coral" },
	{ key: "trash", label: "trash", tone: "mute" },
];

/** The tiers of the findings in one folder and below it, counted from the run's own findings. */
const tierCountsOf = (
	node: FolderNode,
	findingsById: ReadonlyMap<string, ReportFinding>,
): { error: number; warning: number } => {
	const counts = { error: 0, warning: 0 };
	for (const id of node.findings) {
		const finding = findingsById.get(id);
		if (finding?.tier === "error") counts.error += 1;
		else if (finding?.tier === "warning") counts.warning += 1;
	}
	for (const child of node.children) {
		const below = tierCountsOf(child, findingsById);
		counts.error += below.error;
		counts.warning += below.warning;
	}

	return counts;
};

/** The folder screen's props: the report-screen contract, nothing of its own. */
export type FolderBrowserProps = ReportScreenProps;

/**
 * The report organised by folder: the shared tree section plus this report's own
 * rows — names, confidence, `path:line`, the pair diff and the decision strip.
 *
 * The section owns the two panes and the filter; the report only says which
 * kinds to badge, which status key paints a finding's stripe and what the detail
 * body looks like.
 */
export const FolderBrowser = ({
	data,
	params,
	statusOf,
	modes,
	engine,
	snapshotDeps,
	cliNote,
	defaultMode,
	signatureNote,
	percentOf,
}: FolderBrowserProps) => {
	const theme = useTheme();
	const inkOf = (key: string | undefined): string | undefined =>
		key ? (theme.colors.status?.[key]?.content ?? theme.colors.highlighted) : undefined;

	const findingsById = new Map(data.findings.map((finding) => [finding.id, finding]));
	const pairsByFinding = new Map<string, ReportPair>(data.pairs.map((pair) => [pair.findingId, pair]));

	const row = (value: unknown): React.ReactNode => {
		const finding = value as ReportFinding;

		return (
			<>
				<strong>{finding.left?.name ?? "—"}</strong> {finding.right?.name ? `→ ${finding.right.name}` : ""}{" "}
				<RowConf>{fixed(finding.confidence ?? Number.NaN)}</RowConf>
				<RowLoc>{location(finding.left)}</RowLoc>
			</>
		);
	};

	const detail = (value: unknown): React.ReactNode => {
		const finding = value as ReportFinding;
		const pair = pairsByFinding.get(finding.id);
		const score = scorePanelOf(finding, statusOf);

		return (
			<>
				<HeadLine>
					{finding.left?.name ?? "—"}
					{finding.right?.name ? <SubtleText> vs {finding.right.name}</SubtleText> : null}{" "}
					{finding.label ? <Chip $status={statusOf(finding.kind ?? "")}>{finding.label}</Chip> : null}{" "}
					<Chip $nowrap $status={statusOf("accent")}>
						{fixed(finding.confidence ?? Number.NaN)}
					</Chip>{" "}
					<OpenLink href={buildHref("pair", { id: finding.id })}>open pair →</OpenLink>
				</HeadLine>
				<Message>{finding.message}</Message>
				{pair ? (
					<PairPane
						pair={pair}
						decision={finding.decision}
						modes={modes}
						engine={engine}
						snapshotDeps={snapshotDeps}
						cliNote={cliNote}
						defaultMode={defaultMode}
						signatureNote={signatureNote}
						percentOf={percentOf}
					/>
				) : score ? (
					<ThemeProvider theme={reportPanelTheme}>
						<ScorePanel {...score} />
					</ThemeProvider>
				) : null}
				{finding.fix ? <ActionNote text={finding.fix.text} /> : null}
			</>
		);
	};

	return (
		<FolderStructure
			root={data.folders as never}
			findingsById={findingsById}
			selectedFolder={params.folder}
			selectedFinding={params.id}
			countKinds={COUNT_KINDS}
			hrefForFolder={(path) => buildHref("folders", { folder: path })}
			hrefForFinding={(folder, id) => buildHref("folders", { folder, id })}
			accentOf={(value) => inkOf(statusOf((value as ReportFinding).kind ?? ""))}
			renderFinding={(value) => row(value)}
			renderDetail={(value) => detail(value)}
			treeAttrs={(root) => ({ "data-testid": "folder-tree", "data-root": root.path })}
			nodeAttrs={(node, active) => {
				const tiers = tierCountsOf(node, findingsById);

				return {
					"data-testid": "folder-node",
					"data-path": node.path,
					"data-count": node.counts.total,
					"data-count-duplicate": node.counts.duplicate ?? 0,
					"data-count-group": node.counts.group ?? 0,
					"data-count-partial": node.counts.partial ?? 0,
					"data-error": tiers.error,
					"data-warning": tiers.warning,
					"data-open": active ? "true" : "false",
				};
			}}
			rowAttrs={(value) => {
				const finding = value as ReportFinding;

				return {
					"data-testid": "folder-row",
					"data-a": entityId(finding.left),
					"data-b": entityId(finding.right),
					"data-kind": finding.kind ?? "",
					"data-tier": finding.tier ?? "",
					"data-confidence": fixed(finding.confidence ?? Number.NaN),
					"data-finding-id": finding.id,
				};
			}}
			detailAttrs={(value) => {
				const finding = value as ReportFinding;

				return {
					"data-testid": "folder-detail",
					"data-finding-id": finding.id,
					"data-kind": finding.kind ?? "",
					"data-tier": finding.tier ?? "",
					"data-confidence": fixed(finding.confidence ?? Number.NaN),
				};
			}}
		/>
	);
};
