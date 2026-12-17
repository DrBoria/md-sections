// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { render } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { describe, expect, it } from "vitest";
import { codeBoard } from "@md-code/styles/themes";
import { ConnectionsGraph } from "@md-code/sections/default/data-display/ConnectionsGraph/index";
import {
	buildGraph,
	foldEdges,
	visibleIds,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import { textOf } from "@md-code/sections/default/data-display/ConnectionsGraph/model/layout/ribbon-words";
import type {
	EdgeKind,
	GraphEdge,
	GraphNode,
	Link,
	Trunk,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// THE TREE ON THE OWNER'S PAGE. The architecture overview embeds its data as JSON
// (`arch-data`) and hands the section ONE entity through `keep`: the canvas is a
// tree — a centre box, a trunk per (side, kind), a branch per (centre, target,
// kind). The rules of that tree are pinned twice: on a small fixture that runs
// everywhere, and on the owner's three pictures rebuilt from the page's own data,
// the way the page passes it down (`GraphScreen.tsx` → `GraphView.tsx` → the
// section) — what the model answers AND what the canvas then draws.

// The page, with its data embedded (an 18 MB file: read here, never in a script).
// The page, with its data embedded (an 18 MB file: read here, never in a script).
// Its place is read from this file's own URL by hand: the bundler rewrites
// `new URL(…, import.meta.url)`, and under jsdom `fileURLToPath` refuses the URL.
const PAGE = resolve(
	decodeURIComponent(import.meta.url.replace(/^file:\/\//, "")),
	"..",
	"../../../../../../apps/Jabberwock/reports/architecture-overview.html",
);
const OPEN = '<script type="application/json" id="arch-data">';

// What the page reads of its own data — only the fields it hands to the section.
type PageEntity = { slug: string; name?: string; paths?: string[]; places?: string[]; note?: string | null; fileCount?: number };
type PageEdge = {
	kind: string;
	kinds?: string[];
	scope?: string[];
	from: string;
	to: string;
	fromPath?: string;
	toPath?: string;
	same?: boolean;
	broken?: boolean;
	brokenCount?: number;
	count?: number;
	declared?: boolean;
};
type PageData = { access?: { kinds?: string[]; entityNodes?: PageEntity[]; entityEdges?: PageEdge[] } };

const loadPage = (): PageData | null => {
	if (!existsSync(PAGE)) return null;
	const html = readFileSync(PAGE, "utf8");
	const at = html.indexOf(OPEN);
	if (at < 0) return null;
	const from = at + OPEN.length;
	return JSON.parse(html.slice(from, html.indexOf("</script>", from))) as PageData;
};

const hasPage = existsSync(PAGE);
let cache: PageData | undefined;
const pageData = (): PageData => {
	if (cache) return cache;
	const data = loadPage();
	if (!data) throw new Error(`[tree-both-ways] ${PAGE} carries no \`arch-data\`: nothing to rebuild the owner's pictures from`);
	cache = data;
	return data;
};

type Scene = { nodes: GraphNode[]; edges: GraphEdge[]; edgeKinds: EdgeKind[]; centre: string };
type Graph = ReturnType<typeof buildGraph>;

// The kinds of one arrow (the merged ones, or its single kind).
const kindsOf = (e: { kind: string; kinds?: string[] }): string[] => e.kinds ?? [e.kind];

/**
 * What the page hands the section for one entity and one filter chip — the
 * report's own three steps, mirrored: the entity's edges (both sides), its boxes,
 * the chip's edges, the layering (who reaches it on the left, it in the middle,
 * the rest on the right), the chip order, and the report's node/edge mapping.
 */
const sceneOf = (data: PageData, slug: string, kind: string): Scene => {
	const all = data.access?.entityEdges ?? [];
	const entityEdges = all.filter((e) => e.to === slug || e.from === slug);
	const involved = new Set([slug, ...entityEdges.flatMap((e) => [e.from, e.to])]);
	const entities = (data.access?.entityNodes ?? []).filter((n) => involved.has(n.slug));
	const edges = (kind === "all" ? [...entityEdges] : entityEdges.filter((e) => kindsOf(e).includes(kind))).map(
		(e: PageEdge): GraphEdge => ({
			from: e.from,
			to: e.to,
			kind: e.kind,
			kinds: kindsOf(e),
			via: e.scope ?? [],
			broken: e.broken,
			same: e.same,
			fromLabel: e.fromPath,
			toLabel: e.toPath,
			count: (e.broken && e.brokenCount ? e.brokenCount : e.count) || undefined,
			muted: e.declared === true && e.count == null,
		}),
	);
	// The layering: a box with more arrows INTO the entity than out of it sits on
	// the left; every other box sits on the right.
	const score = new Map<string, number>();
	for (const e of entityEdges) {
		if (e.from === e.to) continue;
		if (e.to === slug) score.set(e.from, (score.get(e.from) ?? 0) + 1);
		if (e.from === slug) score.set(e.to, (score.get(e.to) ?? 0) - 1);
	}
	const columns: Record<string, number> = { [slug]: 1 };
	for (const [box, value] of score) columns[box] = value > 0 ? 0 : 2;
	const nodes = entities.map(
		(n): GraphNode => ({
			id: n.slug,
			label: n.places?.length || n.note ? (n.name ?? n.slug) : ((n.paths ?? [])[0] ?? n.slug),
			lines: [],
			detail: n.note ?? undefined,
			count: n.fileCount || undefined,
			dashed: !n.fileCount,
			column: columns[n.slug],
		}),
	);
	// The chips in the filter's own order, then every other kind of the page.
	const vocabulary = [...new Set([...entityEdges.flatMap(kindsOf), ...(data.access?.kinds ?? [])])];
	return { nodes, edges, edgeKinds: vocabulary.map((key) => ({ key, tone: key })), centre: slug };
};

/**
 * The section's own reading of that scene: its self-relations are badges (no
 * wire), the centre's box carries one count row per kind, and the layout is asked
 * for the tree of the centre. The boxes and wires it hands the layout are kept
 * too, so a case may ask the model again with one more wire.
 */
const partsOf = (scene: Scene): { drawNodes: GraphNode[]; drawEdges: GraphEdge[]; order: string[] } => {
	const { nodes, edgeKinds, centre } = scene;
	const drawEdges = scene.edges.filter((e) => e.from !== e.to);
	const visible = visibleIds({ nodes, edges: scene.edges, focus: null, showAll: false, keep: [centre] });
	const order = edgeKinds.map((k) => k.key);
	const sums = new Map<string, { count: number; refused: number }>();
	for (const w of foldEdges(drawEdges)) {
		if (w.from !== centre && w.to !== centre) continue;
		const at = sums.get(w.kind) ?? { count: 0, refused: 0 };
		if (w.muted !== true) at.count += w.count ?? 1;
		at.refused += w.refused ?? (w.broken === true ? (w.count ?? 1) : 0);
		sums.set(w.kind, at);
	}
	const rows = [...sums.entries()]
		.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
		.map(([kind, n]) => ({ kind, text: textOf(kind, n.count, n.refused) }));
	const drawNodes = nodes
		.filter((n) => visible.has(n.id))
		.map((n) => (n.id === centre && rows.length ? { ...n, lines: rows.map((r) => r.text), allLines: true } : n));
	return { drawNodes, drawEdges, order };
};

const graphOf = (scene: Scene): Graph => {
	const { drawNodes, drawEdges, order } = partsOf(scene);
	return buildGraph(drawNodes, drawEdges, { kindOrder: order, centre: scene.centre });
};

// The box at the other end of one of the centre's wires.
const otherOf = (centre: string, e: GraphEdge): string => (e.from === centre ? e.to : e.from);

// The trunk a branch hangs on: its side and its kind.
const trunkOf = (g: Graph, l: Link): Trunk | undefined => g.trunks.find((t) => t.side === l.kind && t.kind === l.edge.kind);

/**
 * What the model answers for a centre, whatever the data: ONE trunk per (side,
 * kind), ONE branch per (centre, target, kind) that touches the centre (a
 * self-loop is none), every branch starting on its own trunk — which spans
 * EXACTLY its base to its farthest branch each way, so it never ends in mid-air
 * and no branch starts off it — and every branch landing on its own box, at a
 * port inside it.
 */
const expectATree = (g: Graph, centre: string, edges: readonly GraphEdge[]): void => {
	const pairs = new Set(
		edges
			.filter((e) => e.from !== e.to && (e.from === centre || e.to === centre))
			.filter((e) => g.positions.has(otherOf(centre, e)))
			.map((e) => `${otherOf(centre, e)}|${e.kind}`),
	);
	expect(g.links).toHaveLength(pairs.size);
	expect(new Set(g.trunks.map((t) => `${t.side}|${t.kind}`)).size).toBe(g.trunks.length);
	for (const l of g.links) {
		const t = trunkOf(g, l);
		const ob = g.positions.get(otherOf(centre, l.edge));
		const name = `branch ${l.edge.from}->${l.edge.to} (${l.edge.kind})`;
		expect(t, `${name}: no trunk of its (side, kind)`).toBeTruthy();
		expect(l.points[0][0], `${name}: off its trunk's x`).toBe(t?.x);
		expect(l.points[0][1], `${name}: above its trunk`).toBeGreaterThanOrEqual(t?.topY ?? 0);
		expect(l.points[0][1], `${name}: below its trunk`).toBeLessThanOrEqual(t?.bottomY ?? 0);
		expect(l.points[1][1]).toBe(l.points[0][1]);
		expect(l.points[1][0]).toBe(l.kind === "right" ? ob?.x : (ob?.x ?? 0) + (ob?.w ?? 0));
		expect(l.points[0][1], `${name}: beside its box`).toBeGreaterThanOrEqual(ob?.y ?? 0);
		expect(l.points[0][1], `${name}: beside its box`).toBeLessThanOrEqual((ob?.y ?? 0) + (ob?.h ?? 0));
	}
	for (const t of g.trunks) {
		const ys = g.links.filter((l) => trunkOf(g, l) === t).map((l) => l.points[0][1]);
		expect(ys.length).toBeGreaterThan(0);
		expect(t.topY).toBe(Math.min(t.baseY, ...ys));
		expect(t.bottomY).toBe(Math.max(t.baseY, ...ys));
	}
};

// The scene on the canvas, as the page asks for it: one entity through `keep`.
const drawn = (scene: Scene): { edges: Element[]; trunks: Element[] } => {
	render(
		createElement(
			ThemeProvider,
			{ theme: codeBoard },
			createElement(ConnectionsGraph, {
				nodes: scene.nodes,
				edges: scene.edges,
				edgeKinds: scene.edgeKinds,
				keep: [scene.centre],
			}),
		),
	);
	return {
		edges: [...document.querySelectorAll("[data-edge]")],
		trunks: [...document.querySelectorAll("[data-trunk]")],
	};
};

// The wire a group draws (its first path; the second is the invisible hit path).
const wireOf = (group: Element): Element => group.querySelectorAll("path")[0];

/**
 * The heads on one wire. Every head a wire names must be DEFINED in the document
 * — a head is never missing.
 */
const headsOf = (wire: Element): { start: string | null; end: string | null } => {
	const named = (attr: string): string | null => {
		const id = /^url\(#(.+)\)$/.exec(wire.getAttribute(attr) ?? "")?.[1] ?? null;
		if (id) expect(document.getElementById(id), `arrowhead #${id} is not defined`).toBeTruthy();
		return id;
	};
	return { start: named("marker-start"), end: named("marker-end") };
};

// THE LEGEND OF ONE WIRE (the owner's decision): solid + arrowhead — the pair is
// observed; short dash `"3 3"` + arrowhead, NOT red — declared but never seen;
// long dash `"7 5"` + STRICTLY RED (`#e5484d`) with CROSSES at the ends instead
// of arrowheads — forbidden. `cg-cross-*` replaces `cg-arrow-broken*` entirely.
const RED = "#e5484d";

/**
 * What the canvas draws for a tree: EVERY branch and EVERY trunk — a refused
 * branch too, dashed in the refusal ink — and ONE head per branch end: on the
 * target for a branch that leaves it, on the trunk's base for one that runs
 * into the centre (a both-ways branch gets both). Never none, never two.
 * A forbidden pair's end mark is a cross; every other pair's is an arrowhead.
 */
const expectDrawnTree = (scene: Scene, g: Graph): void => {
	const { edges, trunks } = drawn(scene);
	expect(edges).toHaveLength(g.links.length);
	expect(trunks).toHaveLength(g.trunks.length);
	for (const l of g.links) {
		const name = `branch ${l.edge.from}->${l.edge.to} (${l.edge.kind})`;
		const el = edges.find((x) => wireOf(x).getAttribute("d") === l.path);
		expect(el, `${name} is not drawn`).toBeTruthy();
		const heads = headsOf(wireOf(el as Element));
		// The centre's head is the trunk's, on its base: a branch never repeats it.
		expect(heads.start, `${name}: a second head on the centre end`).toBeNull();
		if (l.inward && !l.both) expect(heads.end, `${name}: a head on a branch that only runs into the centre`).toBeNull();
		else expect(heads.end, `${name}: no head on its target`).not.toBeNull();
		// The legend: a forbidden pair wears the long dash, the strictly red ink and
		// CROSSES; every other pair stays solid/short-dashed with its kind's arrow.
		// An inward-only branch wears its mark on the trunk's stub (seen above), so
		// its end is checked only when the branch itself wears no stub head.
		const dash = wireOf(el as Element).getAttribute("stroke-dasharray");
		const stroke = wireOf(el as Element).getAttribute("stroke");
		const wearsEnd = !(l.inward && !l.both);
		if (l.edge.broken === true) {
			expect(dash, `${name}: a forbidden pair's dash`).toBe("7 5");
			expect(stroke, `${name}: a forbidden pair's ink is strictly red`).toBe(RED);
			if (wearsEnd) expect(heads.end ?? "", `${name}: a forbidden pair wears a cross, never an arrow`).toMatch(/^cg-cross-/);
		} else if (l.edge.muted === true) {
			expect(dash, `${name}: a declared-only pair keeps its short dash`).toBe("3 3");
			if (wearsEnd) expect(heads.end ?? "", `${name}: a declared-only pair keeps its arrowhead`).toMatch(/^cg-arrow-/);
		} else {
			expect(dash, `${name}: an observed pair is solid`).toBeNull();
			if (wearsEnd) expect(heads.end ?? "", `${name}: an observed pair wears its kind's arrowhead`).toMatch(/^cg-arrow-/);
		}
	}
	for (const t of g.trunks) {
		const name = `trunk ${t.side}|${t.kind}`;
		const el = trunks.find((x) => x.getAttribute("data-trunk") === `${t.box}|${t.side}|${t.kind}`);
		expect(el, `${name} is not drawn`).toBeTruthy();
		const [stub, run] = el?.querySelectorAll("path") ?? [];
		const base = headsOf(stub as Element);
		// ONE head on the base when a branch runs into the centre; none on the run.
		expect(base.end).toBeNull();
		expect(base.start !== null, `${name}: its inward branches have no head on the centre`).toBe(t.inward);
		expect(headsOf(run as Element)).toEqual({ start: null, end: null });
	}
};

describe("the tree's rules, on a small fixture", () => {
	// `keep` reaches `twin` both ways (`twin` is the heavier way back), `out` only
	// by leaving, `into` only by being reached, `refused` by a pair the architecture
	// refuses in every place — and `keep` names itself.
	const centre = "keep";
	const nodes: GraphNode[] = [
		{ id: "keep", label: "keep", column: 1 },
		{ id: "twin", label: "twin", column: 2 },
		{ id: "out", label: "out", column: 2 },
		{ id: "into", label: "into", column: 0 },
		{ id: "refused", label: "refused", column: 2 },
	];
	const edges: GraphEdge[] = [
		{ from: "keep", to: "twin", kind: "import", count: 2 },
		{ from: "twin", to: "keep", kind: "import", count: 7 },
		{ from: "keep", to: "out", kind: "import" },
		{ from: "into", to: "keep", kind: "import" },
		{ from: "keep", to: "refused", kind: "import", broken: true, count: 3 },
		{ from: "keep", to: "keep", kind: "import", muted: true },
	];
	const scene: Scene = { nodes, edges, edgeKinds: [{ key: "import", tone: "changed" }], centre };
	// The self-loop is handed to the model ON PURPOSE: it must change nothing.
	const g = buildGraph(nodes, edges, { centre, kindOrder: ["import"] });

	it("gives one branch per (centre, target, kind), each on its trunk, and no self-loop a trunk or a branch", () => {
		expectATree(g, centre, edges);
		expect(g.links).toHaveLength(4);
		expect(g.trunks.map((t) => `${t.side}|${t.kind}`)).toEqual(["left|import", "right|import"]);
		expect(g.links.some((l) => l.edge.from === l.edge.to)).toBe(false);
		const loopless = buildGraph(
			nodes,
			edges.filter((e) => e.from !== e.to),
			{ centre, kindOrder: ["import"] },
		);
		expect(g.links.map((l) => l.path)).toEqual(loopless.links.map((l) => l.path));
		expect(g.trunks).toEqual(loopless.trunks);
	});

	it("makes a kind that runs both ways ONE branch, both ways, on the port of the direction it keeps — the larger count", () => {
		const pair = g.links.filter((l) => otherOf(centre, l.edge) === "twin");
		expect(pair).toHaveLength(1);
		expect(pair[0].both).toBe(true);
		expect(pair[0].inward).toBe(true);
		expect(pair[0].edge.from).toBe("twin");
		expect(pair[0].edge.count).toBe(7);
		// Its y is the port of ITS ribbon on `twin` — the one that LEAVES `twin` —
		// never the one of the direction that was folded into it.
		const ribbons = g.ribbons.filter((r) => r.box === "twin" && r.side === "left");
		const out = ribbons.find((r) => r.dir === "out")?.seats[0].y;
		const inn = ribbons.find((r) => r.dir === "in")?.seats[0].y;
		expect(pair[0].points[0][1]).toBe(out);
		expect(out).not.toBe(inn);
		// The other three keep their one direction.
		const of = (id: string): Link | undefined => g.links.find((l) => otherOf(centre, l.edge) === id);
		expect([of("out")?.both, of("out")?.inward]).toEqual([undefined, false]);
		expect([of("into")?.both, of("into")?.inward]).toEqual([undefined, true]);
	});

	it("draws every branch and trunk, with one head per branch end — the both-ways pair is one line, two heads", () => {
		expectDrawnTree(scene, g);
		// The doubled line is gone: `twin` is one wire, named by the direction it keeps.
		expect(document.querySelector('[data-edge="keep->twin"]')).toBeNull();
		expect(document.querySelector('[data-edge="twin->keep"]')).toBeTruthy();
		// A refused branch is a wire too: dashed, the refusal's own dash.
		expect(wireOf(document.querySelector('[data-edge="keep->refused"]') as Element).getAttribute("stroke-dasharray")).toBe("7 5");
	});
});

describe("the legend of one wire: the refused cross, the declared dash, the observed solid", () => {
	const centre = "keep";
	const nodes: GraphNode[] = [
		{ id: "keep", label: "keep", column: 1 },
		{ id: "seen", label: "seen", column: 0 },
		{ id: "heard", label: "heard", column: 0 },
		{ id: "banned", label: "banned", column: 2 },
		{ id: "named", label: "named", column: 2 },
	];
	const edges: GraphEdge[] = [
		// into the centre ONLY and broken: its cross can only live on the trunk's stub.
		{ from: "seen", to: "keep", kind: "import", broken: true, count: 1 },
		// out of the centre and broken: the branch end wears the target's cross.
		{ from: "keep", to: "banned", kind: "import", broken: true, count: 2 },
		// an observed pair: solid, arrowhead, never red.
		{ from: "keep", to: "seen", kind: "use" },
		{ from: "keep", to: "heard", kind: "declare", count: 4 },
		{ from: "keep", to: "named", kind: "import", muted: true, count: 5 },
	];
	const scene: Scene = {
		nodes,
		edges,
		edgeKinds: ["import", "use", "declare"].map((key) => ({ key, tone: key })),
		centre,
	};
	const g = buildGraph(nodes, edges, { centre, kindOrder: ["import", "use", "declare"] });

	// The wire one edge group draws, by its `data-edge` name.
	const wire = (name: string): Element => wireOf(document.querySelector(`[data-edge="${name}"]`) as Element);

	it("a broken branch is long-dashed in strictly red and wears a cross, never an arrow", () => {
		drawn(scene);
		const ban = wire("keep->banned");
		expect(ban.getAttribute("stroke-dasharray")).toBe("7 5");
		expect(ban.getAttribute("stroke")).toBe(RED);
		expect(ban.getAttribute("marker-end") ?? "").toMatch(/^url\(#cg-cross-/);
		expect(ban.getAttribute("marker-end") ?? "").not.toMatch(/cg-arrow-/);
		expect(ban.getAttribute("marker-start")).toBeNull();
	});

	it("a not-broken, not-muted branch stays solid in its kind's colour with its arrowhead", () => {
		drawn(scene);
		const use = wire("keep->seen");
		expect(use.getAttribute("stroke-dasharray")).toBeNull();
		expect(use.getAttribute("marker-end") ?? "").toMatch(/^url\(#cg-arrow-/);
		expect(use.getAttribute("marker-end") ?? "").not.toMatch(/cg-cross-/);
	});

	it("a muted (declared-only) wire keeps its short dash and its arrowhead", () => {
		drawn(scene);
		const named = wire("keep->named");
		expect(named.getAttribute("stroke-dasharray")).toBe("3 3");
		expect(named.getAttribute("marker-end") ?? "").toMatch(/^url\(#cg-arrow-/);
		expect(named.getAttribute("stroke")).not.toBe(RED);
	});

	it("a broken inward pair puts the cross on the trunk's stub and no arrow on that trunk", () => {
		const { trunks } = drawn(scene);
		// The only inward pair of `import` on the LEFT is the broken `seen->keep`:
		// `left|import` is a trunk of only refusals, so its stub wears the cross.
		const el = trunks.find((x) => x.getAttribute("data-trunk") === "keep|left|import") as Element;
		const stub = el.querySelectorAll("path")[0];
		expect(stub.getAttribute("marker-start") ?? "").toMatch(/^url\(#cg-cross-/);
		expect(stub.getAttribute("marker-start") ?? "").not.toMatch(/cg-arrow-/);
		expect(stub.getAttribute("stroke")).toBe(RED);
		// No arrow marker anywhere on that trunk (stub or run).
		const trunk = trunks.find((x) => x.getAttribute("data-trunk") === "keep|left|import");
		for (const p of trunk?.querySelectorAll("path") ?? []) {
			expect(p.getAttribute("marker-start") ?? "").not.toMatch(/cg-arrow-/);
			expect(p.getAttribute("marker-end") ?? "").not.toMatch(/cg-arrow-/);
		}
		// The broken out-branch still wears nothing on the centre end (trunk's stub).
		expect(wire("keep->banned").getAttribute("marker-start")).toBeNull();
	});

	it("`ArrowDefs` declares both crosses and no arrow marker for the refusal ink", () => {
		drawn(scene);
		expect(document.getElementById("cg-cross-broken")).toBeTruthy();
		expect(document.getElementById("cg-cross-broken-dim")).toBeTruthy();
		expect(document.getElementById("cg-arrow-broken")).toBeNull();
		expect(document.getElementById("cg-arrow-broken-dim")).toBeNull();
	});
});

// The owner's three pictures, rebuilt from the page's own data. They are skipped,
// with this title, when the page is not where the report writes it.
describe.skipIf(!hasPage)("the owner's three pictures, from the page's own data", () => {
	const cases = [
		// «doubled lines»: one kind ran both ways to `barrel` — two parallel lines.
		["section", "export"],
		// «empty pieces that lead nowhere»: `barrel` stood there with no line to it.
		["pureFunction", "declare"],
		// «a line goes down to nowhere»: six bare boxes under one trunk.
		["theme", "export"],
	] as const;
	const caseOf = (centre: string, kind: string): { scene: Scene; g: Graph } => {
		const scene = sceneOf(pageData(), centre, kind);
		return { scene, g: graphOf(scene) };
	};

	for (const [centre, kind] of cases) {
		it(`${centre} / ${kind}: one branch per (centre, target, kind), each on its trunk and landing on its box`, () => {
			const { scene, g } = caseOf(centre, kind);
			expectATree(g, centre, scene.edges);
		});

		it(`${centre} / ${kind}: every branch and every trunk is drawn, with one head per branch end`, () => {
			const { scene, g } = caseOf(centre, kind);
			expectDrawnTree(scene, g);
		});
	}

	it("section / export: the pair with `barrel` is ONE branch, both ways, carrying the larger count", () => {
		const { scene, g } = caseOf("section", "export");
		const to = scene.edges.find((e) => e.from === "section" && e.to === "barrel");
		const back = scene.edges.find((e) => e.from === "barrel" && e.to === "section");
		// The owner's case: the kind runs both ways between the two boxes.
		expect(to).toBeTruthy();
		expect(back).toBeTruthy();
		const pair = g.links.filter((l) => otherOf("section", l.edge) === "barrel");
		expect(pair).toHaveLength(1);
		expect(pair[0].both).toBe(true);
		expect(pair[0].inward).toBe(true);
		const larger = (to?.count ?? 1) >= (back?.count ?? 1) ? to : back;
		expect(pair[0].edge).toBe(larger);
	});

	it("pureFunction / declare: the one pair with `barrel` has its branch, and the canvas draws it", () => {
		const { scene, g } = caseOf("pureFunction", "declare");
		const pair = scene.edges.filter(
			(e) => (e.from === "pureFunction" && e.to === "barrel") || (e.from === "barrel" && e.to === "pureFunction"),
		);
		// The owner's case: ONE edge between the two, and the architecture refuses it.
		expect(pair).toHaveLength(1);
		expect(pair[0].broken).toBe(true);
		const branch = g.links.filter((l) => otherOf("pureFunction", l.edge) === "barrel");
		expect(branch).toHaveLength(1);
		const { edges } = drawn(scene);
		expect(edges.some((el) => wireOf(el).getAttribute("d") === branch[0].path)).toBe(true);
	});

	it("theme / export: the self-loop is neither a trunk nor a branch", () => {
		const scene = sceneOf(pageData(), "theme", "export");
		const loop = scene.edges.find((e) => e.from === "theme" && e.to === "theme");
		// The owner's case: the box names itself.
		expect(loop).toBeTruthy();
		const { drawNodes, drawEdges, order } = partsOf(scene);
		const withLoop = buildGraph(drawNodes, [...drawEdges, loop as GraphEdge], { kindOrder: order, centre: "theme" });
		const without = graphOf(scene);
		expect(withLoop.links.map((l) => l.path)).toEqual(without.links.map((l) => l.path));
		expect(withLoop.trunks).toEqual(without.trunks);
	});
});
