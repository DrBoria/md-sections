import type { ReportPlace } from "@md-code/sections/default/report/model/types";

/** A side as the report names an entity: `path#Name`, empty when there is no side. */
export const entityId = (place: ReportPlace | null | undefined): string =>
	place === null || place === undefined ? "" : `${place.path ?? ""}#${place.name ?? ""}`;
