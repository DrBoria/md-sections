import { Empty } from "@md-code/components/empty";
import { pairTheme } from "@md-code/styles";
import React, { useEffect, useRef, useState } from "react";
import { ThemeProvider } from "styled-components";

import { PairBoard } from "@md-code/sections/default/report/PairBrowser/board/index";
import { viewOf } from "@md-code/sections/default/report/PairBrowser/view";
import type { PairBoardView } from "@md-code/sections/default/report/PairBrowser/view";
import { PairDetail } from "@md-code/sections/default/report/PairBrowser/detail";
import { PairModes } from "@md-code/sections/default/report/PairBrowser/modes";
import { PairLegend } from "./legend";
import { BoardSlot, Frame, Head, HeadCell } from "@md-code/sections/default/report/PairBrowser/styles";
import { gutterFor } from "@md-code/sections/default/report/model/gutter";
import type { PairPanelProps } from "./types";
import type { ReportDecision } from "@md-code/sections/default/report/model/types";

// ── ONE PAIR, DRAWN ─────────────────────────────────────────────────────────
//
// The frame the pair appears in, wherever it appears: the mode strip, the tone
// legend, the column head, the board and — for a pair that draws nothing — the
// console text the run printed instead. The three states it owns (mode, corridor,
// folds) are the reader's, not the route's, so they live here and survive nothing:
// every screen that shows a pair shows it with the same controls.
//
// It is the same frame the pair screen and the folder/group panes show, so the
// modes arrive from the report (a run with snapshots offers snapshot modes) and
// the zone theme is installed by the screen, not here.

/**
 * What one board needs to be drawn: the pair, its scored decision and the
 * report's own rules — the panel's props are the superset, so the pane takes its
 * half out of them and adds only the corridor the reader chose, rather than
 * spelling the same fifteen fields a second time.
 */
export type PairPaneProps = Pick<
	PairPanelProps,
	| "pair"
	| "modes"
	| "snapshotDeps"
	| "engine"
	| "tokenize"
	| "cliNote"
	| "defaultMode"
	| "signatureNote"
> & {
	/** The sentence the run printed for the finding: what the CLI block shows. */
	message?: string;
	/** The scored decision of the pair's finding: the legend's score line reads it. */
	decision?: ReportDecision | null;
	/** The corridor widths offered, narrowest first (default 3, 4, 5). */
	gutters?: readonly number[];
	/** The corridor width the pane opens with (default: the widest offered). */
	gutter?: number;
	/** Whether the folds open with the pane (default: closed, blocks only). */
	revealed?: boolean;
};

/** The words a snapshot head puts over its middle columns. */
const middleLabel = (mode: string): string =>
	mode === "a11y" ? "screen reader" : mode === "styles" ? "resolved css" : "html snapshot";

/**
 * The pair's board beside its controls: what this pair is, how it is drawn, and
 * what the terminal said about it.
 */
export const PairPane = ({
	pair,
	message,
	decision,
	modes,
	gutters = [3, 4, 5],
	gutter: initialGutter,
	revealed: initialRevealed = false,
	snapshotDeps,
	engine,
	tokenize,
	defaultMode,
	signatureNote,
	cliNote,
}: PairPaneProps) => {
	const firstMode = modes[0]?.key ?? "";
	const [mode, setMode] = useState(() => defaultMode?.(pair, decision) ?? firstMode);
	const findingId = pair?.findingId;
	// A new pair opens on the mode that explains ITS connection, not the tab the
	// previous pair left open. The effect fires on the PAIR, never on a re-render
	// of the decision (a new object every time the screen is drawn), so it reads
	// the props it picks with through a ref instead of depending on them.
	const pick = useRef({ defaultMode, pair, decision, firstMode });
	pick.current = { defaultMode, pair, decision, firstMode };
	useEffect(() => {
		const { defaultMode: choose, pair: drawn, decision: scored, firstMode: first } = pick.current;
		if (choose !== undefined) setMode(choose(drawn, scored) ?? first);
	}, [findingId]);
	const [gutter, setGutter] = useState(initialGutter ?? gutters[gutters.length - 1] ?? 5);
	const [revealed, setRevealed] = useState(initialRevealed);

	// ONE call for the whole pane: the column head and the board read the SAME view,
	// so they can never disagree about the columns (a head of two cells over a board
	// of five). The context carries everything the engine may need, `deps` included.
	const view: PairBoardView | null = viewOf(
		pair,
		mode,
		gutterFor(gutter),
		{
			text: pairTheme.colors.status.ribbon.content,
			dim: pairTheme.colors.status.dim.content,
		},
		engine,
		snapshotDeps,
	);
	// The head mirrors the board ONE CELL PER COLUMN, whatever their number, plus one
	// spacer cell over each stated corridor — that is why a two-column board keeps its
	// middle track. The first and last column are the two sources; a column between
	// them takes the mode's own middle word.
	const headCells = (view?.columns ?? []).flatMap((column, index, all) => {
		const path = index === 0 || index === all.length - 1 ? (column.path ?? "") : middleLabel(mode);
		const track = column.ratio === undefined ? "minmax(0, 1fr)" : `${column.ratio}fr`;
		const last = index === all.length - 1;
		return last ? [{ path, track }] : [{ path, track }, { path: "", track: `${column.corridor ?? gutterFor(gutter)}px` }];
	});
	const labels = headCells.map((cell) => cell.path);
	const template = headCells.map((cell) => cell.track).join(" ");
	const signal = decision?.signals?.find((entry) => entry.key === mode);

	const cells: React.ReactNode[] = [];
	for (const [index, text] of labels.entries()) {
		cells.push(<HeadCell key={index}>{text}</HeadCell>);
	}

	return (
		<>
			<Frame>
				<PairModes
					modes={modes}
					mode={mode}
					onMode={setMode}
					gutters={gutters}
					gutter={gutter}
					onGutter={setGutter}
					revealed={revealed}
					onReveal={setRevealed}
					decision={decision}
				/>
				<PairLegend
					pair={pair}
					mode={mode}
					label={signal?.label ?? modes.find((entry) => entry.key === mode)?.label}
					score={signal?.score}
					n={signal?.n}
					weight={signal?.weight}
					note={signatureNote?.(pair)}
				/>
				<Head $template={template}>{cells}</Head>
				<BoardSlot>
					{pair === undefined ? (
						<Empty>This finding has no diff to draw.</Empty>
					) : (
						/* The pair zone is installed around the BOARD alone: the frame's
						   chrome stays the page's own tone and type scale. */
						<ThemeProvider theme={pairTheme}>
							<PairBoard
								view={view}
								pair={pair}
								mode={mode}
								gutter={gutter}
								revealed={revealed}
								onReveal={setRevealed}
								tokenize={tokenize}
							/>
						</ThemeProvider>
					)}
				</BoardSlot>
			</Frame>
			<PairDetail pair={pair} message={message} note={cliNote} />
		</>
	);
};
