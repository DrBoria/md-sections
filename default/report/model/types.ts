// The payload a uniqueness report carries, as the views read it.
//
// The CLI writes one JSON object into the page (`<script id="utils-data">`) and
// the three reports (utils / components / entities uniqueness) differ only in
// their vocabulary, never in the shape of this document — so the shape lives
// here, once, and every screen is typed by it.
//
// Every colour the payload carries (`signals[].color`, `findings[].color`, …) is
// DATA of the report: the views never paint it directly. A view turns a kind or
// a signal key into a key of the nearest zone's `colors.status` map, which is
// how the same document renders in any zone theme (README §3.4).

// The pair's payload shapes live beside the pair's logic and the analysis shapes
// beside the lanes that draw them; the document carries both, so they are named
// here — as types, never as a barrel.
export type {
	PairRange,
	ReportPair,
	ReportPairCell,
	ReportPairColumn,
	ReportPairConnection,
	ReportPairEnd,
	ReportPairNote,
	ReportPairRange,
	ReportPairRow,
	ReportPairRowAnnot,
	ReportPairRowMarks,
	ReportPairSide,
	ReportPairSpan,
} from "@md-code/sections/default/report/model/pair/types";
import type { ReportPair } from "@md-code/sections/default/report/model/pair/types";
export type {
	ReportAstBlock,
	ReportAstNode,
	ReportAstUnmatched,
	ReportDeclaration,
	ReportDeclarationPart,
	ReportFlowSite,
	ReportFlowStep,
	ReportNameSite,
	ReportPairAnalysis,
	ReportPairAst,
	ReportPairNames,
	ReportSnapshot,
	ReportSnapshotRow,
} from "@md-code/sections/default/report/model/lanes/types";

/** One named place a finding compares: a local name and where it sits. */
export interface ReportPlace {
	name?: string;
	path?: string;
	line?: number;
}

/**
 * One scored signal in a decision: the document's own signal entry
 * (`ReportSignal`, declared below) plus the numbers the run computed.
 */
export interface ReportDecisionSignal extends ReportSignal {
	score: number;
	/** How many valid observations the engine compared for this category; absent on older reports. */
	n?: number;
	weight: number;
	contribution: number;
	/** Whether a gate let this score through. */
	applied?: boolean;
	evidence?: readonly { key?: string; label?: string; value?: string }[];
}

/** The scored decision the report already computed for a finding. */
export interface ReportDecision {
	/** The engine's `C` term; the panel prints it only as the term `C`. */
	confidence?: number;
	/** The final score (`S × C`) — the one number every screen shows. */
	score?: number;
	weights?: Record<string, number>;
	/** The one threshold the pair's score was read against. */
	threshold?: number;
	signals?: readonly ReportDecisionSignal[];
	/** The sentences that explain the score; `tone` is the reason's own key. */
	why?: readonly { text?: string; tone?: string }[];
}

/** One rule of a scoring category, with the label the report gives it. */
export interface ReportConfigRule {
	id: string;
	label: string;
	scoreWeight: number;
	evidenceWeight: number;
}

/** One scoring category as the run configured it. */
export interface ReportConfigCategory {
	id: string;
	label: string;
	weight: number;
	rules: readonly ReportConfigRule[];
}

/** How evidence turns into a confidence, as the engine runs it. */
export interface ReportConfidenceConfig {
	alpha: number;
	beta: number;
	m: number;
	penaltyExponent: number;
	decay: number;
}

/** The scoring model a run used: categories, evidence arithmetic and the cut. */
export interface ReportVerdictConfig {
	categories: readonly ReportConfigCategory[];
	confidence: ReportConfidenceConfig;
	threshold: number;
}

/**
 * The engine's own decision for one pair: the numbers the verdict was made
 * from, exactly as `decide()` returned them. A report never re-derives them.
 */
export interface ReportEngineDecision {
	similarity?: number;
	categories?: readonly { id: string; weight: number; score: number }[];
	mass?: number;
	n?: number;
	k?: number;
	validity?: number;
	volume?: number;
	confidence?: number;
	score?: number;
	threshold?: number;
}

/** One finding kind as the page reads it: the ESLint code, its label and its count. */
export interface ReportPageKind {
	id: string;
	label: string;
	count: number;
}

/** One signal the run declares: key, caption, short name, what it measures, its ink, and the words of its middle column. */
export interface ReportSignal {
	key: string;
	label: string;
	short?: string;
	what?: string;
	color?: string;
	/** The middle-column header for this mode's board ("html snapshot", "ast match", …). */
	middle?: string;
}

/** One finding: a local item, the canonical item it was matched against, or both. */
export interface ReportFinding {
	id: string;
	code?: string;
	params?: string;
	kind?: string;
	label?: string;
	/**
	 * The kinds a group finding spans, each with its WHOLE label. A row shows one
	 * badge per entry; a pair finding leaves this absent and keeps `kind`/`label`.
	 */
	kinds?: readonly { id: string; label: string }[];
	color?: string;
	severity?: string;
	severityLabel?: string;
	severityColor?: string;
	left?: ReportPlace | null;
	right?: ReportPlace | null;
	/** The final score the engine decided on (`S × C`), never its C term. */
	score?: number;
	/** A group row's score: the weakest link among its members. */
	clusterScore?: number;
	tier?: string;
	message?: string;
	fix?: { text?: string } | null;
	decision?: ReportDecision | null;
	evidence?: readonly { key?: string; label?: string; value?: string }[];
	/** Why a gate set this finding aside: the filter's name and its sentence. */
	dropped?: boolean | { filter?: string; reason?: string };
	/** The function body a finding has no second side to compare with. */
	body?: string;
	/** A cluster's per-member switches: one link per absorbed item. */
	clusterMembers?: readonly ReportClusterMember[];
	members?: readonly ReportMember[];
	/** How many pairs the CLI kept for this group — the row states it next to the switches. */
	pairs?: number;
	clusterPair?: boolean;
	hasPair?: boolean;
	pairId?: string;
	/** The similarity group a group row stands for, as the run named it. */
	groupId?: string;
	/** The engine's own decision for this pair, keyed by the same id in `decisions`. */
	engine?: ReportEngineDecision | null;
	/** A member of a group: addressable as a pair, hidden from the findings table. */
	folded?: boolean;
}

/** One switchable member of a cluster finding, as the pair screen lists it. */
export interface ReportClusterMember extends ReportPlace {
	id: string;
	score?: number;
}

/** One member of a cluster: a local item the cluster absorbed. */
export interface ReportMember extends ReportPlace {
	/** The pair finding this member can be opened as, when the run made one. */
	id?: string;
	/** The kind of the pair this member stands for (`duplicate` / `duplicatedPart`). */
	kind?: string;
	findingId?: string;
	score?: number;
}

/** One similarity group: a canonical item and everything that matched it. */
export interface ReportGroup {
	id: string;
	name: string;
	/** How a list prints the group's title — the name and its size ("Users (4 members)"). */
	label?: string;
	kind?: string;
	count: number;
	duplicates?: number;
	/** The strongest member's final score. */
	maxScore?: number;
	/** The weakest member's final score — the number a group list prints. */
	minScore?: number;
	canonical?: ReportPlace | null;
	/** The sign that decided the group's strongest link (its signal's short name). */
	sign?: string | null;
	findingIds: readonly string[];
	members: readonly ReportMember[];
}

/** One node of the by-folder tree. */
export interface ReportFolder {
	path: string;
	name: string;
	depth: number;
	counts?: Record<string, number>;
	findings?: readonly string[];
	children?: readonly ReportFolder[];
}

/** The run's counters. Every report states the same four. */
export interface ReportStats {
	findings: number;
	pairs: number;
	groups: number;
	folders: number;
}

/** Where the run came from and how it was configured. */
export interface ReportMeta {
	tool?: string;
	version?: string;
	repoName?: string;
	repoRoot?: string;
	generatedAt?: string;
	catalogPath?: string;
	filesScanned?: number;
	appCount?: number;
	canonCount?: number;
	entityCount?: number;
	/** The tabs the page offers, as the report declared them (deep links stay out). */
	tabs?: readonly { key: string; label: string }[];
}

/** The whole report document. */
export interface ReportData {
	meta: ReportMeta;
	stats: ReportStats;
	/** The three finding kinds, in reading order, each with its count. */
	kinds: readonly ReportPageKind[];
	signals?: readonly ReportSignal[];
	findings: readonly ReportFinding[];
	pairs: readonly ReportPair[];
	groups: readonly ReportGroup[];
	folders: ReportFolder;
	/** The engine's decision for every pair page, keyed by the finding's id. */
	decisions?: Readonly<Record<string, ReportEngineDecision>>;
	/** The scoring model the run used. */
	config?: ReportVerdictConfig;
}
