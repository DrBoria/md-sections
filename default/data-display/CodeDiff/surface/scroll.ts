import type { SyncGroup } from "@md-code/sections/default/data-display/CodeDiff/columns/types";

/**
 * The pure wiring of synced scroll: tie every pane of a group to whichever
 * pane moved, per requested axis. Returns the undo functions — the hook only
 * calls them on cleanup. A `busy` latch stops the echo (A scrolls B, B's scroll
 * event must not scroll A back).
 */

export const paneOf = (root: HTMLElement, id: string): HTMLElement | null => {
	const cell = root.querySelector(`[data-column="${CSS.escape(id)}"]`);
	const pane = cell?.firstElementChild;
	return pane instanceof HTMLElement ? pane : null;
};

const axesOf = (group: SyncGroup): ("scrollTop" | "scrollLeft")[] => {
	const axis = group.axis ?? "xy";
	const axes: ("scrollTop" | "scrollLeft")[] = [];
	if (axis.includes("y")) axes.push("scrollTop");
	if (axis.includes("x")) axes.push("scrollLeft");
	return axes;
};

/** Wire one axis of one group; returns its undo. */
const wireAxis = (panes: readonly HTMLElement[], axis: "scrollTop" | "scrollLeft"): (() => void) => {
	let busy = false;
	const offs: (() => void)[] = [];
	let timer: ReturnType<typeof setTimeout> | null = null;
	for (const pane of panes) {
		const handler = (): void => {
			if (busy) return;
			busy = true;
			for (const other of panes) if (other !== pane) other[axis] = pane[axis];
			// Reset AFTER the echo events settle. setTimeout(0), not rAF: a
			// throttled/embedded frame callback would leave the latch stuck and
			// break sync after the first scroll.
			timer = setTimeout(() => {
				busy = false;
				timer = null;
			}, 0);
		};
		pane.addEventListener("scroll", handler);
		offs.push(() => pane.removeEventListener("scroll", handler));
	}
	return () => {
		offs.forEach((off) => off());
		if (timer !== null) clearTimeout(timer);
	};
};

/** The scroll groups of a board: the explicit ones, plus one group per shared
 * column key. A column with no key scrolls alone. */
export const groupsOf = (root: HTMLElement, sync: readonly SyncGroup[]): SyncGroup[] => {
	const cells = [...root.querySelectorAll<HTMLElement>("[data-column]")];
	const byKey = (axis: "x" | "y", field: "scrollX" | "scrollY"): SyncGroup[] => {
		const groups = new Map<string, string[]>();
		for (const cell of cells) {
			const key = cell.dataset[field];
			if (key === undefined) continue;
			groups.set(key, [...(groups.get(key) ?? []), cell.dataset.column ?? ""]);
		}
		return [...groups]
			.filter(([, columns]) => columns.length > 1)
			.map(([key, columns]) => ({ columns, axis, key }));
	};
	return [...sync, ...byKey("x", "scrollX"), ...byKey("y", "scrollY")];
};

/** Wire every group; returns the single undo of all of them. */
export const wireSync = (root: HTMLElement, sync: readonly SyncGroup[]): (() => void) => {
	const offs: (() => void)[] = [];
	for (const group of groupsOf(root, sync)) {
		const panes = group.columns.map((id) => paneOf(root, id)).filter((pane): pane is HTMLElement => pane !== null);
		if (panes.length < 2) continue;
		for (const axis of axesOf(group)) offs.push(wireAxis(panes, axis));
	}
	return () => offs.forEach((off) => off());
};
