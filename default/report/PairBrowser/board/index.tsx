// ── ONE PAIR, DRAWN ─────────────────────────────────────────────────────────
//
// The code-diff board applied to one pair and one mode. This file only renders:
// `view.ts` arranges the facts, `tokens.ts` paints the source, and the board owns
// the look. The pair zone theme is installed by the pair panel above, so a pair
// can be embedded in any page without repainting it (README §2/§6).

import { Board as CodeDiff } from "@md-code/sections/default/data-display/CodeDiff/board/index";
import { adaptLegacyBoard } from "@md-code/sections/default/data-display/CodeDiff/model/index";
import type { MemberLink, Ribbon } from "@md-code/sections/default/data-display/CodeDiff/model/index";
import type { ReportPair } from "@md-code/sections/default/report/model/types";
import { defaultTokenize } from "@md-code/sections/default/report/PairBrowser/board/tokens";
import type { PairTokenize } from "@md-code/sections/default/report/PairBrowser/board/tokens";
import type { PairBoardView } from "@md-code/sections/default/report/PairBrowser/view";
import { ConnectionsList, LegendLine, LegendRow } from "@md-code/sections/default/report/PairBrowser/styles";
import { reasonOf } from "@md-code/sections/default/report/model/lanes/words";
import React from "react";

export interface PairBoardProps {
	/** The arranged board to draw: the pane asked the engine for it once, so the
	 *  column head and this board can never disagree about the columns. `null`
	 *  when the mode has no board — this component then draws nothing. */
	view: PairBoardView | null;
	/** The pair on screen. */
	pair?: ReportPair;
	/** Its mode: the key the report's tab strip selected. */
	mode: string;
	/** How many lanes the mode leaves for the join: 3, 4 or 5. */
	gutter?: number;
	/** Whether every collapse is opened. */
	revealed?: boolean;
	/** The board reports a fold-button toggle; without it the state stays read-only. */
	onReveal?: (revealed: boolean) => void;
	/** A report's own highlighter; the default paints Prism tokens with the pair inks. */
	tokenize?: PairTokenize;
}

/** The page vocabulary a lane's tone is written in: same, differs, unique. */
const toneOf = (tone: string | undefined): string =>
	tone === "unique" ? "unique" : tone === "same" || tone === "duplicate" ? "same" : "differs";

/** What one drawn lane joins, read off the links the board resolved it from. */
interface ConnectionWords {
	readonly id: string;
	readonly tone: string;
	readonly label?: string;
	readonly aNames: readonly string[];
	readonly aLines: readonly string[];
	readonly bNames: readonly string[];
	readonly bLines: readonly string[];
}

/** The names each side declares per line, as the pair's links spell them. */
const namesByLine = (links: readonly MemberLink[], side: "left" | "right"): ReadonlyMap<string, string> => {
	const names = new Map<string, string>();
	for (const link of links) {
		const end = link[side];
		if (end === null || end.line === undefined) continue;
		names.set(String(end.line), end.name);
	}

	return names;
};

/** One entry per DRAWN lane: `resolveLanes` may glue several links into one
 *  ribbon, and then the names of the whole run are joined with ";". The
 *  `data-label` is the lane's REASON, never its rule word (§5.0). */
const connectionWords = (
	ribbons: readonly Ribbon[],
	links: readonly MemberLink[],
	reasons: ReadonlyMap<string, string> = new Map(),
): ConnectionWords[] => {
	const left = namesByLine(links, "left");
	const right = namesByLine(links, "right");
	const words: ConnectionWords[] = [];
	for (const ribbon of ribbons) {
		const columns = [...new Set(ribbon.ends.filter((end) => end.gap === undefined).map((end) => end.column))].sort(
			(a, b) => Number(a) - Number(b),
		);
		const rowsOf = (column: string | undefined): readonly string[] =>
			column === undefined
				? []
				: (ribbon.ends.find((end) => end.column === column && end.gap === undefined)?.rows ?? []).map((row) =>
						String(row),
					);
		const named = (rows: readonly string[], names: ReadonlyMap<string, string>): { names: string[]; lines: string[] } => {
			const found: { names: string[]; lines: string[] } = { names: [], lines: [] };
			for (const row of rows) {
				const name = names.get(row);
				if (name === undefined) continue;
				found.names.push(name);
				found.lines.push(row);
			}

			return found;
		};
		const a = named(rowsOf(columns[0]), left);
		const b = named(rowsOf(columns[columns.length - 1]), right);
		const baseId = ribbon.id.includes("#") ? ribbon.id.slice(0, ribbon.id.lastIndexOf("#")) : ribbon.id;
		const label = reasons.get(ribbon.id) ?? reasons.get(baseId) ?? ribbon.label;
		words.push({
			id: ribbon.id,
			tone: toneOf(ribbon.tone),
			...(label === undefined ? {} : { label }),
			aNames: a.names,
			aLines: a.lines,
			bNames: b.names,
			bLines: b.lines,
		});
	}

	return words;
};

/**
 * One pair of files, drawn: the mode's columns, the correspondence ribbons and the
 * board's own geometry.
 */
export const PairBoard = ({
	view,
	pair,
	mode,
	revealed = false,
	onReveal,
	tokenize = defaultTokenize,
}: PairBoardProps) => {
	// The pane arranged this view once; this file only draws it.
	if (view === null) return null;

	const adapted = adaptLegacyBoard({ columns: [...view.columns], connections: view.connections, blocks: [] });
	// A corridor after EVERY column but the last: each column states the corridor
	// drawn after it, so N columns → N−1 corridors. The ribbons live in the
	// corridor; with none they would be painted behind the columns and vanish.
	const corridors = view.columns.map((column) => column.corridor);
	// A column id is a POSITION; the grammar lives in the column's PATH. The highlighter
	// therefore never sees a bare id, and a snapshot's middle strips — which are not
	// code at all — are announced by the column's own `plain` flag, not guessed from the id.
	const paths = new Map(view.columns.map((column) => [column.id, column.path]));
	const plainOf = new Set(view.columns.filter((column) => column.plain === true).map((column) => column.id));
	const plain: PairTokenize = (text, column) => {
		const id = column ?? "";
		return plainOf.has(id) ? [{ text }] : tokenize(text, paths.get(id));
	};
	const astLanes = pair?.analysis?.ast?.lanes ?? [];
	const astRules = mode === "ast" ? new Map(astLanes.map((lane) => [lane.id, lane.rule])) : new Map<string, string>();
	const astLegend = [...new Set(astRules.values())];
	const reasons = new Map<string, string>();
	const remember = (id: string | undefined, text: string): void => {
		if (id !== undefined && text !== "") reasons.set(id, text);
	};
	for (const list of [pair?.connections, pair?.structureConnections, pair?.controlFlowConnections]) {
		for (const conn of list ?? []) {
			remember(
				conn.connectionId,
				reasonOf(
					conn.leftName ?? "",
					conn.rightName ?? "",
					conn.tone === "differs" || conn.tone === "diff" ? "mismatch" : "match",
					conn.x,
				),
			);
		}
	}
	for (const lane of astLanes) {
		remember(lane.id, reasonOf(lane.leftName ?? "", lane.rightName ?? "", lane.state, lane.x));
	}
	for (const links of Object.values(pair?.links ?? {})) {
		for (const link of links) {
			remember(
				link.connectionId,
				reasonOf(
					link.leftName ?? "",
					link.rightName ?? "",
					link.tone === "differs" || link.tone === "diff" ? "mismatch" : "match",
					link.x,
				),
			);
		}
	}
	const connections = connectionWords(adapted.ribbons, pair?.links?.[mode] ?? [], reasons);

	return (
		<>
			<CodeDiff
				key={mode}
			columns={adapted.columns}
				ribbons={adapted.ribbons}
				corridors={corridors}
				sync={view.sync}
				tokenize={plain}
				state={{ revealed }}
				events={
					onReveal === undefined
						? undefined
						: { "board:revealChange": (payload: { revealed: boolean }) => onReveal(payload.revealed) }
				}
				config={{ boardHeight: "68vh", fullMount: 120 }}
			/>
			{astLegend.length > 0 ? (
				<LegendRow data-testid="pair-ast-legend" title={astLegend.join(", ")}>
					{astLegend.map((rule) => (
						<LegendLine key={rule} title={rule} data-rule={rule}>
							{rule}
						</LegendLine>
					))}
				</LegendRow>
			) : null}
			{/* What the board DRAWS, as data: a model reads the lanes here instead of
			    measuring the arcs. Invisible, and out of the layout's way. */}
			<ConnectionsList data-testid="pair-connections">
				{connections.map((connection) => (
					<li
						key={connection.id}
						data-ribbon-id={connection.id}
						data-tone={connection.tone}
						data-a-name={connection.aNames.join(";")}
						data-a-line={connection.aLines.join(";")}
						data-b-name={connection.bNames.join(";")}
						data-b-line={connection.bLines.join(";")}
						data-label={connection.label ?? ""}
					/>
				))}
			</ConnectionsList>
		</>
	);
};
