import { Chip } from "@md-code/components/chip";
import { Column } from "@md-code/components/containers";
import { Empty } from "@md-code/components/empty";
import { Row } from "@md-code/components/row";
import { Separator } from "@md-code/components/separator";
import { Stack } from "@md-code/components/stack";
import { StatGrid } from "@md-code/components/stat-grid";
import { SubtleText } from "@md-code/components/subtle-text";
import { TextLink } from "@md-code/components/text-link";
import { PlainText } from "@md-code/components/typography";
import { fixed } from "@md-code/utils/format";
import { ellipsisPath } from "@md-code/utils/text";
import React from "react";

import { buildHref } from "@md-code/sections/default/report/model/hash";
import type { ReportData } from "@md-code/sections/default/report/model/types";
import { Panel } from "@md-code/sections/default/report/Panel/index";
import { Prose } from "@md-code/sections/default/report/Prose/index";
import { VerdictPanel } from "@md-code/sections/default/report/VerdictPanel/index";

import { Grid, NoteBlock } from "./styles";

// What the run found, in one screen: the findings counter, the three kinds of
// finding, the sentence about what was compared and the biggest similarity
// groups. A reader who opens only this screen should already know whether to
// keep reading.
//
// The tiles are the report's own three kinds, in the order the report reads
// them; every label and count arrives in the payload, so this screen never
// invents a kind. The verdict panel is the compact form of the same model the
// pair screen prints in full.

export interface SummaryBoardProps {
	data: ReportData;
	/** A finding kind or signal key → a key of the nearest zone's status map. */
	statusOf: (key: string) => string | undefined;
	/** The counter across the top: the number of findings. */
	stats: React.ReactNode;
	/** The paragraph under the tiles: what was compared, and against what. */
	note?: React.ReactNode;
	/** How many groups the middle panel lists (default 8). */
	top?: number;
	/** The noun for one group member, pluralized by the report ("util" / "utils"). */
	memberWord?: (count: number) => string;
}

/** A rule between the rows of a panel — never after the last one. */
const withRules = (rows: React.ReactNode[]): React.ReactNode[] =>
	rows.flatMap((row, index) => (index === rows.length - 1 ? [row] : [row, <Separator key={index} $dashed $status="edge" />]));

/**
 * The report's opening screen: the findings counter, the three kinds, the
 * biggest groups and the verdict model in its summary form.
 *
 * The layout is the section's; the counter, the kind labels, the compared
 * sentence and the noun a group counts are the report's.
 */
export const SummaryBoard = ({
	data,
	statusOf,
	stats,
	note,
	top = 8,
	memberWord = (count: number): string => `${count} ${count === 1 ? "item" : "items"}`,
}: SummaryBoardProps) => {
	const { meta, groups, kinds } = data;
	const listed = groups.slice(0, top);

	const tileRows: React.ReactNode[] = kinds.map((kind) => (
		<Row key={kind.id} data-testid={`tile-${kind.id}`} data-kind={kind.id} data-count={kind.count}>
			<Chip $nowrap $status={statusOf(kind.id)}>
				{kind.label}
			</Chip>
			<Stack $grow />
			<strong>{kind.count}</strong>
		</Row>
	));

	const groupRows: React.ReactNode[] = listed.map((group) => (
		<Row key={group.id}>
			<Stack $grow>
				<Column>
					<TextLink href={buildHref("findings")} $status="accent" $underline={false}>
						{group.label ?? group.name}
					</TextLink>
					<SubtleText>
						{group.canonical?.path ? ellipsisPath(group.canonical.path, 2) : `${group.kind} group`}
					</SubtleText>
				</Column>
			</Stack>
			<Chip $nowrap>{memberWord(group.count)}</Chip>
			<Chip $nowrap $status={statusOf("accent")}>
				{fixed(group.minScore ?? Number.NaN)}
			</Chip>
		</Row>
	));

	return (
		<Stack>
			<StatGrid>{stats}</StatGrid>
			<Grid>
				<Panel heading="What the run concluded" actions={<SubtleText>{meta.repoName}</SubtleText>}>
					{withRules(tileRows)}
					{note ? (
						<NoteBlock>
							<Prose>
								<PlainText $tone="dim">{note}</PlainText>
							</Prose>
						</NoteBlock>
					) : null}
				</Panel>
				<Panel
					heading="Biggest groups"
					actions={
						<TextLink href={buildHref("findings")} $status="accent" $underline={false}>
							all groups →
						</TextLink>
					}
				>
					{groupRows.length === 0 ? <Empty>No groups — nothing matched anything.</Empty> : withRules(groupRows)}
				</Panel>
				<VerdictPanel config={data.config} compact />
			</Grid>
		</Stack>
	);
};
