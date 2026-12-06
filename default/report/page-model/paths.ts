// ── PATHS, SIDES AND KEYS OF THE STAND ──────────────────────────────────────
//
// The ESLint report states ABSOLUTE file paths; the page prints them RELATIVE to
// the stand root. ONE normalisation here lets every model and every test compare
// the same form, whichever side it comes from.
//
// The stand is that of `apps/Jabberwock`: the pages under `apps/Jabberwock/reports`
// and the report the CLI writes are generated from the SAME stand.

import type { ReportPlace } from "@md-code/sections/default/report/model/types";

import type { Side } from "./types";

/** The stand whose root both the pages and the report are generated in. */
export const STAND_ROOT = "apps/Jabberwock";

/** The stand root as a full path segment, slash on both sides. */
const ROOT_SEGMENT = `/${STAND_ROOT}/`;

/**
 * The path relative to the stand root: everything up to and including the LAST
 * `/apps/Jabberwock/` segment is stripped. A path without that segment — one
 * that is already relative, say — is returned unchanged.
 */
export const relativeToRoot = (absolutePath: string): string => {
	const at = absolutePath.lastIndexOf(ROOT_SEGMENT);

	return at < 0 ? absolutePath : absolutePath.slice(at + ROOT_SEGMENT.length);
};

/** Whether two paths name the same file, whatever form each one is written in. */
export const samePath = (a: string, b: string): boolean => relativeToRoot(a) === relativeToRoot(b);

/** The absence of a number, stated as one: never a fake 0 (which is a line). */
export const NO_NUMBER = Number.NaN;

/** One payload place as the side the page model reports. */
export const sideOf = (place: ReportPlace | null | undefined): Side => ({
	name: place?.name ?? "",
	path: place?.path ?? "",
	line: place?.line ?? NO_NUMBER,
});

/**
 * The prefix a finding id carries for a kind: `duplicate:` for a duplicate,
 * `partial:` for a duplicated part, `group:` for a folded group. An unknown
 * kind keeps its own name, so it can only match a row that states the same.
 */
export const kindPrefixOf = (kind: string): string =>
	kind === "duplicatedPart" ? "partial" : kind === "groupOfDuplicates" ? "group" : kind;

/** A name as a key carries it: trimmed, exact — case is kept. */
const nameOf = (name: string): string => name.trim();

/**
 * The identity of a finding, built from everything both sources state: the kind
 * prefix, the LEFT place and BOTH names. One left side has many partners —
 * without the right name every partner of an entity would share one key, and a
 * pair would be compared with the wrong one.
 *
 * The right PATH is not part of the key: a message names its right side but
 * never places it.
 */
export const findingKey = (
	kindPrefix: string,
	leftPath: string,
	leftName: string,
	rightName: string,
): string => `${kindPrefix}:${relativeToRoot(leftPath)}#${nameOf(leftName)}=>${nameOf(rightName)}`;
