import { Button } from "@md-code/components/button";
import { Chip } from "@md-code/components/chip";
import { FilterBar } from "@md-code/components/filter-bar";
import { Row } from "@md-code/components/row";
import { Select } from "@md-code/components/select";
import type { TOption } from "@md-code/components/select";
import { SliderField } from "@md-code/components/slider-field";
import { SubtleText } from "@md-code/components/subtle-text";
import { SORTS } from "@md-code/sections/default/report/model/table";
import type { ReportPageKind, ReportSignal } from "@md-code/sections/default/report/model/types";
import React from "react";

// The filter block under the search box: which kind, which comparison groups
// score above a floor, and in what order. It draws the state the screen holds —
// no filtering of its own — and every control it shows is a component of the
// design system placed in a `FilterBar` line.

export interface FindingsToolbarProps {
	/** The three kinds the filter offers, with the label the report gives each. */
	kinds: readonly ReportPageKind[];
	/** The comparison groups the run scored, in reading order. */
	signals: readonly ReportSignal[];
	/** A finding kind or signal key → a key of the nearest zone's status map. */
	statusOf: (key: string) => string | undefined;
	/** The chosen kind, or `all`. */
	kind: string;
	onKind: (kind: string) => void;
	/** One floor per signal key: 0 means "do not filter on this group". */
	floors: Record<string, number>;
	onFloors: (floors: Record<string, number>) => void;
	/** The chosen order. */
	sort: string;
	onSort: (sort: string) => void;
	/** True when at least one dial differs from the default (a reset would change something). */
	dirty: boolean;
	onReset: () => void;
}

/** The order options, as the select wants them. */
const sortOptions: TOption[] = SORTS.map(([value, label]) => ({ value, label }));

/** Kind chips, per-group floors and the order — one filter line each. */
export const FindingsToolbar = ({
	kinds,
	signals,
	statusOf,
	kind,
	onKind,
	floors,
	onFloors,
	sort,
	onSort,
	dirty,
	onReset,
}: FindingsToolbarProps) => {
	// Every kind keeps its chip, a zero one included: the chip states the count the
	// run produced, and a filter a reader cannot click is worse than a zero.
	const total = kinds.reduce((sum, entry) => sum + entry.count, 0);
	const kindChips: React.ReactNode[] = [
		<Chip
			key="all"
			as="button"
			$active={kind === "all"}
			onClick={() => onKind("all")}
			data-testid="kind-chip"
			data-kind="all"
			data-count={total}
			aria-pressed={kind === "all"}
		>
			all
		</Chip>,
	];
	for (const entry of kinds) {
		kindChips.push(
			<Chip
				key={entry.id}
				as="button"
				$active={kind === entry.id}
				$status={statusOf(entry.id)}
				onClick={() => onKind(entry.id)}
				data-testid="kind-chip"
				data-kind={entry.id}
				data-count={entry.count}
				aria-pressed={kind === entry.id}
			>
				{entry.label} ({entry.count})
			</Chip>,
		);
	}

	const floorsNode: React.ReactNode[] = signals.map((signal) => (
		<SliderField
			key={signal.key}
			id={`floor-${signal.key}`}
			data-testid={`floor-${signal.key}`}
			label={<SubtleText>{signal.label}</SubtleText>}
			status={statusOf(signal.key)}
			value={floors[signal.key] ?? 0}
			min={0}
			max={1}
			step={0.05}
			valueLabel={(floors[signal.key] ?? 0).toFixed(2)}
			onChange={(value) => onFloors({ ...floors, [signal.key]: value })}
		/>
	));

	const chosen = sortOptions.find((option) => option.value === sort) ?? null;

	return (
		<FilterBar
			rows={[
				{
					label: <SubtleText>kind</SubtleText>,
					controls: <Row>{kindChips}</Row>,
				},
				{
					label: <SubtleText>group ≥</SubtleText>,
					controls: <Row>{floorsNode}</Row>,
				},
				{
					label: <SubtleText>sort</SubtleText>,
					controls: (
						<Row>
							<Select
								data-testid="sort"
								data-value={chosen?.value ?? ""}
								options={sortOptions}
								value={chosen}
								onChange={(option) => onSort(String(option?.value ?? sort))}
							/>
							{dirty ? (
								<Button weight="outline" size="small" tone="passive" onClick={onReset}>
									reset filters
								</Button>
							) : null}
						</Row>
					),
				},
			]}
		/>
	);
};
