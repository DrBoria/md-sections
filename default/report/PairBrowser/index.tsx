import React, { useEffect, useMemo, useState } from "react";

import { LIST_PAGE, PairList } from "./list";
import { PairPanel as Panel } from "./pane/panel";
import type { PairMode } from "./modes";
import type { PairNote } from "./pane/legend";
import { anchorsGroup, switchableMembersOf } from "@md-code/sections/default/report/model/kinds";
import { matches, shownOf, viewable } from "./rows";
import { Layout } from "./styles";
import type { PairTokenize } from "./board/tokens";
import { buildHref } from "@md-code/sections/default/report/model/hash";
import type { PairEngine } from "./view";
import type { SnapshotDeps } from "@md-code/sections/default/report/model/pair/snapshot/board";
import type { ReportData, ReportDecision, ReportPair } from "@md-code/sections/default/report/model/types";

// ── ONE PAIR, FULL SIZE ─────────────────────────────────────────────────────
//
// The report's core screen: every finding the run can open on the left, the one
// the route names on the right. The address carries the id (`#/pair?id=…`), so a
// finding can be sent to a colleague, and the list follows the open one — a deep
// link lands on the page that holds it, and prev/next walk the filtered list.
//
// What this file owns is the READING of the route and the state of the list; the
// list itself draws rows (list.tsx) and the right pane draws the verdict, the
// board and the members (pane/panel.tsx).

export interface PairBrowserProps {
	/** Every finding and pair of the run, as the payload produced them. */
	data: ReportData;
	/** The finding the route opened. */
	selected?: string;
	/** The modes this report draws, in reading order (default: the payload's signals). */
	modes?: readonly PairMode[];
	/** A finding kind or signal key → a status key of the PAGE zone (the list's chips). */
	statusOf?: (key: string) => string | undefined;
	/** The link of one finding's page: `#/pair?id=…`. */
	hrefOf?: (id: string) => string;
	/** How many findings the list holds per page (default 100). */
	pageSize?: number;
	/** An extra sentence beside the title: what the run says about this pair. */
	note?: React.ReactNode;
	/** The engine rules the snapshot boards cannot own (CSS comparison, similarity). */
	snapshotDeps?: SnapshotDeps;
	/** The caption above the console block; the report's own words. */
	cliNote?: string;
	/** The mode a pair opens on, chosen by the report from the pair's evidence. */
	defaultMode?: (pair: ReportPair | undefined, decision: ReportDecision | null | undefined) => string;
	/** The report's own signature-evidence line for the legend. */
	signatureNote?: (pair: ReportPair | undefined) => PairNote | null;
	/** A report's own highlighter; the default paints Prism tokens with the pair inks. */
	tokenize?: PairTokenize;
	/** The engine of the report's own pair modes (AST / control flow / snapshots). */
	engine?: PairEngine;
	/** The report's noun for the local side of a comparison ("Local util"). */
	localLabel?: string;
	/** The report's noun for the canonical side of a comparison ("Canonical util"). */
	canonicalLabel?: string;
	/** What the member switches replace, in the report's own words ("other:"). */
	membersLabel?: string;
}

/** The route's own link, when the report does not name one. */
const defaultHref = (id: string): string => buildHref("pair", { id });

/**
 * The pair screen: the open finding's diff, its modes and its console output,
 * beside the list of everything else the run can open.
 */
export const PairBrowser = ({
	data,
	selected,
	modes,
	statusOf,
	hrefOf = defaultHref,
	pageSize = LIST_PAGE,
	note,
	snapshotDeps,
	cliNote,
	defaultMode,
	signatureNote,
	tokenize,
	engine,
	localLabel,
	canonicalLabel,
	membersLabel,
}: PairBrowserProps) => {
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(0);
	// The member a group anchor shows on its right side. The route keeps naming the
	// group row; only the right pane, its code and its ribbons follow this choice.
	const [memberId, setMemberId] = useState<string | null>(null);

	const offered: readonly PairMode[] =
		modes ??
		(data.signals ?? []).map((signal) => ({
			key: signal.key,
			label: signal.label,
			what: signal.what,
			status: signal.key,
			middle: signal.middle,
		}));
	const pairs = useMemo(() => new Map(data.pairs.map((pair) => [pair.findingId, pair])), [data.pairs]);
	const groups = useMemo(() => {
		const map = new Map<string, string>();
		for (const group of data.groups ?? []) for (const id of group.findingIds) map.set(id, group.id);

		return map;
	}, [data.groups]);

	// Every finding that can be opened is listed; a member folded into a group row
	// keeps its page but is not listed twice.
	const ordered = useMemo(
		() => data.findings.filter((finding) => viewable(finding) && !finding.clusterPair && finding.folded !== true),
		[data.findings],
	);
	const visible = useMemo(() => ordered.filter((finding) => matches(finding, query)), [ordered, query]);

	// A cluster row without a pair of its own shows the pair it points at.
	const named = data.findings.find((finding) => finding.id === selected) ?? null;
	const pointed = named && !named.hasPair && named.pairId ? data.findings.find((f) => f.id === named.pairId) : null;
	const current = named ? (named.hasPair || anchorsGroup(named) ? named : (pointed ?? named)) : (ordered[0] ?? null);
	const index = current ? visible.findIndex((finding) => finding.id === current.id) : -1;
	const prev = index > 0 ? visible[index - 1] : null;
	const next = index >= 0 && index < visible.length - 1 ? visible[index + 1] : null;

	// A group anchor opens on its FIRST member, which is therefore the current tab
	// from the start; a finding without members clears the switch, so a new row
	// never inherits the previous one's member.
	useEffect(() => {
		const anchor = data.findings.find((finding) => finding.id === current?.id);
		if (anchor === undefined) {
			setMemberId(null);
			return;
		}
		setMemberId(switchableMembersOf(anchor)[0]?.id ?? null);
	}, [current?.id, data.findings]);

	const groupMembers = current === null ? [] : switchableMembersOf(current);
	const member = memberId === null ? null : (groupMembers.find((entry) => entry.id === memberId) ?? null);

	const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
	// A new filter starts the reader at the top of the new list.
	useEffect(() => {
		setPage(0);
	}, [query]);
	// The open finding is always on screen: opening a deep link (or walking to a
	// neighbour across a page boundary) turns the list to the page that holds it.
	useEffect(() => {
		if (index >= 0) setPage(Math.floor(index / pageSize));
	}, [index, pageSize]);
	// A narrower filter can strand the reader past the last page: step back in.
	useEffect(() => {
		if (page > pageCount - 1) setPage(pageCount - 1);
	}, [page, pageCount]);

	const groupId = current ? groups.get(current.id) : undefined;
	// The anchor stays; only its right side is replaced by the chosen member.
	const shown = shownOf(current, member, data.findings);
	const shownPairId = member === null ? current?.id : member.id;
	// A group's own pair entry is filed under the GROUP id; a member tab whose pair
	// the group absorbed still owes a board, so it falls back to that entry.
	const ownPair = current === null ? undefined : pairs.get(current.id);
	const shownPair =
		shownPairId === undefined ? undefined : (pairs.get(shownPairId) ?? (member === null ? undefined : ownPair));

	return (
		<Layout>
			<PairList
				findings={visible.slice(page * pageSize, (page + 1) * pageSize)}
				total={ordered.length}
				selected={current?.id}
				hrefOf={hrefOf}
				statusOf={statusOf ?? (() => undefined)}
				query={query}
				onQuery={setQuery}
				page={page}
				pageCount={pageCount}
				onPage={setPage}
			/>
			<Panel
				// ONE PANEL PER FINDING: a new finding rebuilds the member switcher
				// instead of reconciling the previous group's tabs into the new list.
				key={shown?.id ?? "none"}
				finding={shown}
				pair={shownPair}
				modes={offered}
				hrefOf={hrefOf}
				statusOf={statusOf ?? (() => undefined)}
				prev={prev}
				next={next}
				groupHref={groupId === undefined ? undefined : buildHref("groups", { group: groupId })}
				note={note}
				snapshotDeps={snapshotDeps}
				cliNote={cliNote}
				defaultMode={defaultMode}
				signatureNote={signatureNote}
				tokenize={tokenize}
				engine={engine}
				localLabel={localLabel}
				canonicalLabel={canonicalLabel}
				membersLabel={membersLabel}
				selectedMember={member?.id}
				onMemberSelect={setMemberId}
			/>
		</Layout>
	);
};
