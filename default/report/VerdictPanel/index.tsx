import { Row } from "@md-code/components/row";
import { Separator } from "@md-code/components/separator";
import { Stack } from "@md-code/components/stack";
import { SubtleText } from "@md-code/components/subtle-text";
import { Highlighted, PlainText } from "@md-code/components/typography";
import React from "react";

import { Panel } from "@md-code/sections/default/report/Panel/index";
import { Prose } from "@md-code/sections/default/report/Prose/index";
import type {
	ReportEngineDecision,
	ReportVerdictConfig,
} from "@md-code/sections/default/report/model/types";

import { Lines, Term, Terms } from "./styles";

/**
 * The verdict model, printed as the run actually executes it: the formula, the
 * configured category weights, the evidence arithmetic and — when a pair is
 * open — that pair's own terms.
 *
 * The numbers are plain two-decimal values: no share sign, no "normalized", no
 * second name for the score. The section owns the layout; the configuration and
 * the decision arrive from the report, which took them from the engine.
 */
export interface VerdictPanelProps {
	/** The scoring model the run used. */
	config?: ReportVerdictConfig | null;
	/** The open pair's decision, when one is on screen. */
	decision?: ReportEngineDecision | null;
	/** The summary's form: the model only, without the pair's terms. */
	compact?: boolean;
}

/** A term as the page prints it: two decimals, a dash when the run did not state it. */
const value = (input: number | undefined): string =>
	input !== undefined && Number.isFinite(input) ? input.toFixed(2) : "—";

/** The pair's terms, in the order the formula reads them. */
const TERMS = ["S", "M", "k", "n", "C_valid", "C_volume", "C", "score", "threshold"] as const;

type TermKey = (typeof TERMS)[number];

/** One term of the pair's decision, read from the engine's answer. */
const termValue = (term: TermKey, decision: ReportEngineDecision, threshold: number): number | undefined => {
	if (term === "S") return decision.similarity;
	if (term === "M") return decision.mass;
	if (term === "k") return decision.k;
	if (term === "n") return decision.n;
	if (term === "C_valid") return decision.validity;
	if (term === "C_volume") return decision.volume;
	if (term === "C") return decision.confidence;
	if (term === "score") return decision.score;

	return decision.threshold ?? threshold;
};

/**
 * Whether the engine stored the pair's own terms at all. A warm page can carry
 * the pair without its decision, or with an all-zero placeholder; either way the
 * panel says so in words instead of printing a grid of dashes and zeros.
 */
const storedIn = (decision: ReportEngineDecision): boolean =>
	[
		decision.similarity,
		decision.mass,
		decision.k,
		decision.n,
		decision.validity,
		decision.volume,
		decision.confidence,
		decision.score,
	].some((value) => typeof value === "number" && Number.isFinite(value) && value > 0);

export const VerdictPanel = ({ config, decision, compact = false }: VerdictPanelProps) => {
	if (!config) return null;
	const { confidence } = config;

	return (
		<Panel heading="How the verdict is computed">
			<Prose>
				<PlainText $tone="dim">Verdict = S × C</PlainText>
			</Prose>
			<Lines>
				{config.categories.map((category) => (
					<Row
						key={category.id}
						data-testid="verdict-category"
						data-category={category.id}
						data-weight={category.weight}
					>
						<PlainText>{category.label}</PlainText>
						<Stack $grow />
						<SubtleText>weight {category.weight}</SubtleText>
					</Row>
				))}
			</Lines>
			{compact ? null : (
				<>
					<Separator $dashed $status="edge" />
					<Lines>
						{config.categories.flatMap((category) =>
							category.rules.map((rule) => (
								<Row
									key={`${category.id}:${rule.id}`}
									data-testid="verdict-rule"
									data-rule={rule.id}
									data-score-weight={rule.scoreWeight}
									data-evidence-weight={rule.evidenceWeight}
								>
									<SubtleText>{rule.label}</SubtleText>
									<Stack $grow />
									<SubtleText>
										{rule.scoreWeight} / {rule.evidenceWeight}
									</SubtleText>
								</Row>
							)),
						)}
					</Lines>
				</>
			)}
			<Separator $dashed $status="edge" />
			<Prose>
				<PlainText $tone="dim">
					α {confidence.alpha} · β {confidence.beta} · m {confidence.m} · γ {confidence.penaltyExponent} · decay{" "}
					{confidence.decay}
				</PlainText>
			</Prose>
			{compact ? null : decision && storedIn(decision) ? (
				<Terms data-testid="verdict-pair">
					{TERMS.map((term) => {
						const shown = value(termValue(term, decision, config.threshold));

						return (
							<Term key={term} data-testid="verdict-term" data-term={term} data-value={shown}>
								<SubtleText>{term}</SubtleText>
								<Highlighted>{shown}</Highlighted>
							</Term>
						);
					})}
				</Terms>
			) : (
				<Prose>
					<PlainText $tone="dim">not stored for this pair</PlainText>
				</Prose>
			)}
		</Panel>
	);
};
