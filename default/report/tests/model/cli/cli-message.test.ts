import { describe, expect, it } from "vitest";

import { parseGroupMessage, parseMessage } from "@md-code/sections/default/report/page-model/cli-message";

// The sentence every uniqueness rule prints, taken apart in one place.

const COMPONENT_MESSAGE =
	"`Input` repeats `Submit` — score 0.52 (structure 1.00, styles 0.39, behavior 1.00, accessibility 0.00, framework 0.14, name 0.05)";

describe("parseMessage", () => {
	it("reads a plain duplicate, its score and its per-category numbers", () => {
		expect(parseMessage(COMPONENT_MESSAGE)).toEqual({
			left: "Input",
			right: "Submit",
			kind: "duplicate",
			score: 0.52,
			breakdown: [
				{ id: "structure", score: 1 },
				{ id: "styles", score: 0.39 },
				{ id: "behavior", score: 1 },
				{ id: "accessibility", score: 0 },
				{ id: "framework", score: 0.14 },
				{ id: "name", score: 0.05 },
			],
		});
	});

	it("reads `repeats a part of` as a partial duplicate", () => {
		const parsed = parseMessage(
			"`StreamEvent` repeats a part of `StreamEvent` — score 0.53 (properties 0.83, inheritance 0.00)",
		);

		expect(parsed?.kind).toBe("duplicatedPart");
		expect(parsed?.left).toBe("StreamEvent");
		expect(parsed?.right).toBe("StreamEvent");
		expect(parsed?.score).toBe(0.53);
	});

	it("carries category names it does not know, in the printed order", () => {
		const parsed = parseMessage("`a` repeats `b` — score 0.10 (somethingNew 1.00, signature 0.20)");

		expect(parsed?.breakdown).toEqual([
			{ id: "somethingNew", score: 1 },
			{ id: "signature", score: 0.2 },
		]);
	});

	it("ignores the trailing note the rule may append", () => {
		const parsed = parseMessage(
			"`parseToolInfo` repeats `catalogOf` — score 0.72 (signature 0.77, structure 1.00) — compared without shared usage: parse",
		);

		expect(parsed?.score).toBe(0.72);
		expect(parsed?.breakdown).toEqual([
			{ id: "signature", score: 0.77 },
			{ id: "structure", score: 1 },
		]);
	});

	it("refuses text that is not a uniqueness message", () => {
		expect(parseMessage("something else entirely")).toBeNull();
		expect(parseMessage("`a` repeats `b` — score nope (signature 0.20)")).toBeNull();
		expect(parseMessage("`a` repeats `b` — score 0.20 (signature)")).toBeNull();
	});
});

// A group of duplicates is ONE message: the anchor, then every OTHER member
// with its file and line, the size of the group, the weakest pair's score and
// the categories of that pair. The anchor's own place is the place the linter
// attached the message to, passed in by the caller.

const GROUP_MESSAGE =
	"`TaskNode` is duplicated by `TaskNode` (src/a.ts:5), `TaskNode` (src/b.ts:9) — group of 2 duplicates — score 0.66 (properties 0.82, methods 0.62)";

describe("parseGroupMessage", () => {
	it("reads the anchor, every other member with its place, the score and the categories", () => {
		expect(parseGroupMessage(GROUP_MESSAGE, { path: "src/anchor.ts", line: 3 })).toEqual({
			kind: "groupOfDuplicates",
			anchor: { name: "TaskNode", path: "src/anchor.ts", line: 3 },
			members: [
				{ name: "TaskNode", path: "src/a.ts", line: 5 },
				{ name: "TaskNode", path: "src/b.ts", line: 9 },
			],
			count: 2,
			score: 0.66,
			breakdown: [
				{ id: "properties", score: 0.82 },
				{ id: "methods", score: 0.62 },
			],
		});
	});

	it("reads a group of four: every other member, its path and its line, in message order", () => {
		const message =
			"`A` is duplicated by `B` (src/b.ts:5), `C` (src/c.ts:9), `D` (src/d.ts:12) — group of 3 duplicates — score 0.50 (structure 0.90)";
		const parsed = parseGroupMessage(message, { path: "src/a.ts", line: 3 });

		expect(parsed?.members).toEqual([
			{ name: "B", path: "src/b.ts", line: 5 },
			{ name: "C", path: "src/c.ts", line: 9 },
			{ name: "D", path: "src/d.ts", line: 12 },
		]);
		expect(parsed?.score).toBe(0.5);
	});

	it("reads a message that lists one member, and says the group has one", () => {
		const message = "`A` is duplicated by `B` (src/b.ts:7) — group of 1 duplicates — score 0.80 (structure 0.80)";
		const parsed = parseGroupMessage(message);

		expect(parsed?.members).toHaveLength(1);
		expect(parsed?.count).toBe(1);
	});

	it("states no anchor place when the caller has none", () => {
		const parsed = parseGroupMessage(GROUP_MESSAGE);

		expect(parsed?.anchor).toEqual({ name: "TaskNode", path: "", line: 0 });
	});

	it("refuses text that is not a group, a member without a place or a count that disagrees", () => {
		expect(parseGroupMessage(COMPONENT_MESSAGE)).toBeNull();
		expect(parseGroupMessage("`A` is duplicated by `B` — group of 1 duplicates — score 0.80 (structure 0.80)")).toBeNull();
		expect(
			parseGroupMessage("`A` is duplicated by `B` (src/b.ts) — group of 1 duplicates — score 0.80 (structure 0.80)"),
		).toBeNull();
		expect(
			parseGroupMessage("`A` is duplicated by `B` (src/b.ts:7) — group of 2 duplicates — score 0.80 (structure 0.80)"),
		).toBeNull();
		expect(parseGroupMessage("`A` is duplicated by `B` (src/b.ts:7) — group of 1 duplicates")).toBeNull();
	});
});
