// ── THE TWO TONE VOCABULARIES OF THE PAIR PAYLOAD ───────────────────────────
//
// The pair document carries two shapes, and each shape has ONE spelling:
//
//   • `MemberLink.tone` (the `pair.links` tables) states the zone's own two
//     status keys: `same` (red — the two sides correspond) and `differs`
//     (green — the member exists on one side only).
//   • `ReportPairConnection.tone` (the `pair.connections`, `structureConnections`
//     and `controlFlowConnections` lanes the shared reader `correspondence.ts`
//     reads) states the payload's own two keys: `same` and `diff`. The reader
//     maps `diff` to the zone's green `differs`.
//
// These helpers are the ONE place the observation-to-tone mapping lives, so a
// product builder imports the vocabulary instead of spelling its own copy.

/** The `MemberLink.tone` vocabulary of the `pair.links` tables (zone status keys). */
export type LinkTone = "same" | "differs";

/** The `ReportPairConnection.tone` vocabulary of the connection lanes (payload keys). */
export type LaneTone = "same" | "diff";

/** The `MemberLink.tone` of one observation: a match is `same`, everything else is `differs`. */
export const linkToneOf = (state: string): LinkTone => (state === "match" ? "same" : "differs");

/** The `ReportPairConnection.tone` of one link verdict: a two-sided agreement is `same`, any one-sided or differing member is `diff`. */
export const laneToneOf = (tone: string | undefined): LaneTone => (tone === "same" ? "same" : "diff");
