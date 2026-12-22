import { fixed } from "@md-code/utils/format";
import React from "react";

import { Dot, LegendLine, LegendRow, NoteRight } from "@md-code/sections/default/report/PairBrowser/styles";
import type { ReportNameSite, ReportPairNames } from "@md-code/sections/default/report/model/lanes/types";
import { LANE_WORDS, laneCaption, stateOfShare } from "@md-code/sections/default/report/model/lanes/words";
import type { ReportPair } from "@md-code/sections/default/report/model/types";

// ── WHAT THE BOARD'S TONES MEAN ─────────────────────────────────────────────
//
// Five fixed lines — a correspondence, a one-sided item, the state a ribbon
// states, an outline inside a lane, silence — plus the facts only this pair
// carries: the names the two sides declare in common, and the score and weight
// the open mode was given.
//
// The words describe the DRAWING, never a verdict: a ribbon names what was
// compared and how it ended, never a share of the block's items and never a
// match with a sign. The numbers arrive from the payload and are never
// recomputed here.

/** A line a report adds to the legend, with the tooltip that explains it. */
export interface PairNote {
	title: string;
	body: React.ReactNode;
}

/** The line a signature pair adds when its analysis names the sites on both sides. */
const evidenceOf = (
	names: ReportPairNames,
	leftName: string,
	rightName: string,
): React.ReactNode => (
	<LegendLine $ink title="the names the two sides declare">
		{laneCaption("declared name", leftName, rightName, stateOfShare(names.score))}
	</LegendLine>
);

/** The report's own legend line, wrapped like every other one. */
const noteLineOf = (note: PairNote): React.ReactNode => <LegendLine title={note.title}>{note.body}</LegendLine>;

export interface PairLegendProps {
	/** The pair the board draws; its signature analysis holds the shared names. */
	pair?: ReportPair;
	/** The open mode's key. */
	mode: string;
	/** What the open mode is called, when it scored. */
	label?: React.ReactNode;
	/** The score the decision gave this mode, 0..1. */
	score?: number;
	/** How many observations were compared for this mode; absent when the report is older. */
	n?: number;
	/** The weight the score was given, 0..1. */
	weight?: number;
	/**
	 * The report's own signature-evidence line, when its signature group compares
	 * something other than the names of the sites above. Absent, the line is the
	 * one the shared analysis shape describes.
	 */
	note?: PairNote | null;
}

/**
 * The legend above the column head: what red, green, outline and silence mean,
 * then the shared names of a signature pair and the open mode's own arithmetic.
 */
export const PairLegend = ({
	pair,
	mode,
	label,
	score,
	n,
	weight,
	note,
}: PairLegendProps) => {
	const names = mode === "signature" ? (pair?.analysis?.signature?.names ?? null) : null;
	const finiteScore = score !== undefined && Number.isFinite(score) ? score : undefined;
	const finiteWeight = weight !== undefined && Number.isFinite(weight) ? weight : undefined;
	const product = finiteScore === undefined || finiteWeight === undefined ? undefined : finiteScore * finiteWeight;
	const siteNameOf = (sites?: readonly ReportNameSite[]): string => sites?.[0]?.name ?? "";
	const evidence =
		mode !== "signature"
			? null
			: note != null
				? noteLineOf(note)
				: names === null
					? null
					: evidenceOf(
							names,
							siteNameOf(names.sites?.left) || (pair?.left?.name ?? ""),
							siteNameOf(names.sites?.right) || (pair?.right?.name ?? ""),
						);

	return (
		<LegendRow
			data-testid="pair-legend"
			data-score={finiteScore}
			data-weight={finiteWeight}
			data-product={product}
		>
			<LegendLine>
				<Dot $status="same" /> red = a correspondence between the two sides
			</LegendLine>
			<LegendLine>
				<Dot $status="differs" /> green = an item present on one side only
			</LegendLine>
			<LegendLine>
				a ribbon names what was compared and how it ended:{" "}
				{LANE_WORDS.same}, {LANE_WORDS.differs}, {LANE_WORDS.oneSided}
			</LegendLine>
			<LegendLine>outline = a difference inside a lane</LegendLine>
			<LegendLine>no ribbon = nothing compared here</LegendLine>
			{evidence}
			{score === undefined || weight === undefined ? null : (
				<NoteRight data-testid="pair-legend-score" data-n={n}>
					{label} {fixed(score)}
					{n === undefined ? "" : ` (${n} compared)`} · weight {weight} = {fixed(score * weight)}
				</NoteRight>
			)}
		</LegendRow>
	);
};
