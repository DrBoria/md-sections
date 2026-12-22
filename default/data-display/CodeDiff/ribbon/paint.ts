import type { MeasuredRibbon } from "./types";
import type { Positioned } from "./hooks/position";
import { paintKey, paintedHot } from "./plateau";
import type { BlockGroup, PaintGroup } from "./plateau";

/**
 * The backdrop PAINTERS: ONE compositing group per COLOUR — every path of the
 * blocks painting that colour — and, inside it, ONE membership group per block
 * (`data-block`, the level hover resolves).
 *
 * THE LAW OF ONE ALPHA: a fill's alpha moves ONTO its colour group (`opacity`)
 * and the shapes inside carry the bare colour — they merge, never stack. Two
 * blocks of one colour share the group, so crossing paths keep the colour of
 * ONE ribbon; a hot block takes another alpha and gets its own group.
 */

export const SVG_NS = "http://www.w3.org/2000/svg";

/** One `<path>` painted in an already decided colour, never stroked. */
export const pathOf = (d: string, fill: string): SVGPathElement => {
	const path = document.createElementNS(SVG_NS, "path");
	path.setAttribute("d", d);
	path.setAttribute("fill", fill);
	path.setAttribute("stroke", "none");
	return path;
};

export interface RibbonGroupArgs {
	readonly shape: MeasuredRibbon;
	/** The paint group's ONE opaque colour, shared by every path. */
	readonly fill: string;
	readonly hot: boolean;
}

/** The paths a ribbon PAINTS: one per connector — the smooth strip itself,
 *  body and approaches together. */
export const ribbonPaths = (shape: MeasuredRibbon): string[] =>
	shape.connectors.map((connector) => connector.path);

/** One ribbon's group: its connector paths in the paint group's opaque colour —
 *  the alpha lives one level up. The group carries no text, no tooltip: the
 *  strip itself is the whole ribbon. */
export const ribbonGroup = ({ shape, fill, hot }: RibbonGroupArgs): SVGGElement => {
	const group = document.createElementNS(SVG_NS, "g");
	group.setAttribute("data-ribbon", shape.id);
	group.setAttribute("data-hot", hot ? "true" : "false");
	for (const d of ribbonPaths(shape)) {
		const path = pathOf(d, fill);
		// The DRAWN arc names its lane, so a reader matches a path to the
		// `pair-connections` entry of the same id. The name differs from the
		// group's `data-ribbon` on purpose: that one is CodeDiff's hit-testing and
		// its tests' selector, and a path must never answer it.
		path.setAttribute("data-ribbon-path", shape.id);
		group.append(path);
	}
	return group;
};

export interface BlockGroupArgs {
	readonly block: BlockGroup;
	/** The units THIS node paints (the hot unit is split into its own node). */
	readonly units: readonly Positioned[];
	/** The paint group's ONE opaque colour, shared by its units. */
	readonly color: string;
	readonly hotRibbon: string | null;
	readonly hotBlock: string | null;
}

/** ONE block = ONE membership group (`data-block`): every unit it paints carries
 *  the paint group's bare colour — the alpha lives one level up. THE LAW: a
 *  block hover burns EVERY member; a unit hover burns that ONE unit WHOLE — its
 *  full path — so the hot chain never stops halfway. */
export const blockGroup = ({ block, units, color, hotRibbon, hotBlock }: BlockGroupArgs): SVGGElement | null => {
	if (units.length === 0) return null;
	const hot = paintedHot(block, hotRibbon, hotBlock);
	const group = document.createElementNS(SVG_NS, "g");
	group.setAttribute("data-block", block.members.join(" "));
	// `data-block-hot` states the BLOCK fact: a split unit burns alone, so its
	// node paints hot while the block itself stays standing.
	group.setAttribute("data-block-hot", hot && block.unitHot !== true ? "true" : "false");
	if (block.unitHot === true) group.setAttribute("data-unit-hot", "true");
	for (const unit of units) group.append(ribbonGroup({ shape: unit.shape, fill: color, hot }));
	return group;
};

export interface PaintGroupArgs {
	readonly group: PaintGroup;
	/** The scene's units by member id, in member order. */
	readonly unitsOf: (members: readonly string[]) => readonly Positioned[];
	readonly hotRibbon: string | null;
	readonly hotBlock: string | null;
}

/** ONE colour = ONE compositing group: `opacity` is that fill's alpha, so every
 *  path of the colour merges into one silhouette. `data-block` keeps the
 *  per-block membership level for hover; `data-paint` names the group. */
export const paintGroup = ({ group, unitsOf, hotRibbon, hotBlock }: PaintGroupArgs): SVGGElement => {
	const node = document.createElementNS(SVG_NS, "g");
	node.setAttribute("data-paint", paintKey(group.color, group.alpha));
	if (group.alpha !== 1) node.setAttribute("opacity", String(group.alpha));
	for (const block of group.blocks) {
		const child = blockGroup({
			block,
			units: unitsOf(block.painted ?? block.members),
			color: group.color,
			hotRibbon,
			hotBlock,
		});
		if (child !== null) node.append(child);
	}
	return node;
};

/** The exact silhouette a paint group PAINTS: every path of every unit it
 *  paints. A cut mask is built from THIS, so a hole and the paint that made it
 *  can never disagree. */
export const silhouettePaths = (
	group: PaintGroup,
	unitsOf: (members: readonly string[]) => readonly Positioned[],
): string[] =>
	group.blocks.flatMap((block) =>
		unitsOf(block.painted ?? block.members).flatMap((unit) => ribbonPaths(unit.shape)),
	);
