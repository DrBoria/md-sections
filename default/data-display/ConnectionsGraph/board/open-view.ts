// WHERE THE CANVAS OPENS. A drawing opens at 100% (its own size, labels readable)
// when its OWN width — the ink: the boxes and the gaps between the columns —
// fits the panel; a wider drawing is fitted by its width and scrolls vertically.
// The canvas the layout reports is the ink PLUS the pill margins, and those
// margins must never shrink a drawing that already fits. `fit` is the customer's
// click: the whole drawing, canvas margins and all. A view centred on the canvas
// instead of the ink leaves the drawing off to one side, which is what a reader
// takes for a broken drawing.

import type { Box } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// Zoom limits: 0.5 = a wide drawing still reads at half size, 40 = a very wide
// drawing still reaches 100% (one graph unit per pixel), the size labels are made at.
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 40;

// The viewport: a scale and the graph-space origin of its top-left corner.
type View = { s: number; x: number; y: number };

// The element's pixel size (the width/height pair a placed box carries).
type Size = Pick<Box, "w" | "h">;

// The drawing's own span in graph units: from its first box to the last, without
// the canvas margins (which hold room for pills the drawing may not use).
type Ink = { x0: number; x1: number };

// The opening view: the drawing's LEFT-TOP corner wherever it overflows the canvas,
// centred in the axes it fits. When the panel is narrower than the canvas but
// still as wide as the ink, it is the INK that is centred — the empty margins hang
// off both sides instead of pushing the drawing into one corner.
const startOf = (ask: { s: number; fit: Size; fullW: number; fullH: number; ink?: Ink | null }): View => {
	const { s, fit, fullW, fullH } = ask;
	const viewW = fit.w / s;
	const viewH = fit.h / s;
	const ink = ask.ink ?? null;
	const inkW = ink ? ink.x1 - ink.x0 : 0;
	const inkCentred = ink !== null && inkW <= viewW && fullW > viewW;
	const x = inkCentred && ink ? ink.x0 - (viewW - inkW) / 2 : fullW > viewW ? 0 : (fullW - viewW) / 2;
	return { s, x, y: fullH > viewH ? 0 : (fullH - viewH) / 2 };
};

// The scale the canvas OPENS at: 100% (one graph unit per pixel) when the ink fits
// the panel, the fit-by-width scale when the ink itself is wider than the panel and
// that still reads at half size or better, and 100% (scrolling) when it would not.
// `start: "fit"` keeps the whole-drawing opening for a consumer that wants it.
const openScale = (ask: {
	box: Size;
	fit: Size;
	fullW: number;
	naturalW?: number;
	start?: "natural" | "fit";
}): number => {
	const { box, fit, fullW, start } = ask;
	const naturalW = ask.naturalW ?? fullW;
	if (start === "fit" || !box.w || !fullW) return 1;
	const natural = fit.w / box.w;
	if (naturalW <= box.w) return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, natural));
	const width = fit.w / fullW;
	const pick = width < natural && width >= ZOOM_MIN ? width : natural;
	return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, pick));
};

export { startOf, openScale, ZOOM_MIN, ZOOM_MAX };
export type { View, Size, Ink };
