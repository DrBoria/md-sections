import { DiffLegend } from "@md-code/components/diff-legend";
import { NavTabs } from "@md-code/components/nav-tabs";
import type { NavTab } from "@md-code/components/nav-tabs";
import { PageHeader } from "@md-code/components/page-header";
import { GlobalStyles } from "@md-code/styles";
import React from "react";

import { Frame, LegendBar, Main } from "./styles";

export interface ReportShellProps {
	/** What this report is (a repo name, a tool and its version). */
	subject: React.ReactNode;
	/** Anything on the subject's baseline: a version chip, a date. */
	caption?: React.ReactNode;
	/** The screens this report offers, in reading order. */
	tabs: readonly NavTab[];
	/** The legend lines under the screen: the tone vocabulary of the diff. */
	legend?: readonly { key: string; label: React.ReactNode; status?: string; title?: string }[];
	/** The line the legend opens with — the page's own counts, before the swatches. */
	legendLead?: React.ReactNode;
	/** The run facts the page header carries for a reader that cannot see it. */
	meta?: { tool?: string; version?: string; files?: number; entities?: number };
	children?: React.ReactNode;
}

/**
 * The report's frame: the page column, its header, the tab strip, the screen and
 * the tone legend under it.
 *
 * The shell draws the LAYOUT only — which screens exist, what the header says,
 * which legends a run needs and what each one means are the report's, passed in
 * as data. Every colour is a contract field of the zone theme the report root
 * installs, so the same shell paints the page and, one zone down, a panel.
 */
export const ReportShell = ({ subject, caption, tabs, legend, legendLead, meta, children }: ReportShellProps) => {
	const entries = (legend ?? []).map((entry) => ({
		key: entry.key,
		label: entry.label,
		status: entry.status,
		title: entry.title,
	}));

	return (
		<Frame>
			{/* The report root owns the page reset: one copy, in the shell every
			    report renders, instead of one per product entry point. */}
			<GlobalStyles />
			<div
				data-testid="header"
				data-tool={meta?.tool}
				data-version={meta?.version}
				data-files={meta?.files}
				data-entities={meta?.entities}
			>
				<PageHeader title={subject} aside={caption} />
			</div>
			<NavTabs tabs={tabs} />
			<Main>{children}</Main>
			{entries.length > 0 ? (
				<LegendBar data-testid="legend">
					<DiffLegend entries={entries}>{legendLead}</DiffLegend>
				</LegendBar>
			) : null}
		</Frame>
	);
};
