/**
 * ── ONE LANE, ONE SLOT (BOUNDED PACKING) ──────────────────────────────────
 *
 * A corridor is a vertical strip between two columns, and every lane crossing
 * it needs its own height. A corridor's lanes are PACKED into disjoint slots:
 *   1. every lane states its NATURAL band: a centre (its ends' midpoint, or a
 *      gap lane's gap Y), its end span and a thickness (label 16, red 6, gap 4);
 *   2. the band `[lo, hi]` is an INVARIANT of the output: EVERY returned slot
 *      satisfies `lo <= slot.top` and `slot.bottom <= hi` BY CONSTRUCTION, not
 *      by iteration luck. Lanes are placed in hug/centre order from their
 *      natural centres, then contained: a whole-stack shift up when the tail
 *      spills past `hi`, else a contiguous from-`lo` fallback;
 *   3. the pack gap survives while the stack fits; when it overflows, ONE fit
 *      law shrinks every slot proportionally to its natural thickness. Nothing
 *      is displaced off-board;
 *   4. `shift = slotCentre - naturalCentre` records a lane's factual
 *      displacement for consumers, while the ABSOLUTE slot centre is what the
 *      lane is measured at;
 *   5. blocks of one wall divide that wall's vertical extent into equal bands
 *      in block order (top of the topmost unit first), so coinciding blocks
 *      never fight for one slot.
 */
export type { BoardBounds, Positioned } from "./position/slots";
export { positionRibbons } from "./position/ribbons";
