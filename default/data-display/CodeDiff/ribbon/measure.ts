/**
 * ── RIBBON GEOMETRY ────────────────────────────────────────────────────────
 *
 * Pure math, scene-graph free. A ribbon names row ids; this measures their real
 * boxes and returns its closed connector strips. A connector ALWAYS spans two
 * measured row boxes — its ends never leave their rows — and the POSITION hook
 * allocates each lane a disjoint slot band inside the corridor.
 */
export { LABEL_THICKNESS } from "./measure/constants";
export type { RibbonColumnBox } from "./measure/boxes";
export { measureRibbon } from "./measure/synthesize";
export type { MeasureArgs } from "./measure/connectors";
