// ── THE PAGE DRIVER ─────────────────────────────────────────────────────────
// Runs in the browser worker (`tests/model/stand.ts`) and is the only place in
// the browser model where a selector, an attribute or a text offset lives; each
// command answers with a whole page state. Everything is read from the RENDERED
// page — the embedded payload is never touched; generated class names are never
// used. A compact row's path/line come from its href id (line 0 if absent).

import { workerData } from "node:worker_threads";

import { chromium } from "playwright";
import type { Browser, Page } from "playwright";

import type { PageState } from "./browser-model";
import type { ListRow, ScorePart } from "./types";

interface DriverData {
	readonly sab: SharedArrayBuffer;
	readonly port: { on: (event: "message", listener: (value: unknown) => void) => void; postMessage: (value: unknown) => void };
	readonly file: string;
}

/** One command the runner sends: its id, its verb and its argument. */
interface DriverRequest {
	readonly id: number;
	readonly command: string;
	readonly arg?: string | number;
}

const data = workerData as DriverData;
const port = data.port;
const flag = new Int32Array(data.sab);
const LOAD_TIMEOUT = 180_000;

let browser: Browser | null = null;
let page: Page | null = null;

/** The open page; the driver opens one before any command reads it. */
const open = (): Page => {
	if (page === null) throw new Error("the page is not open");

	return page;
};

/** One whole read of the rendered page: every list row it draws and the screen's own facts. */
const readPage = (): Promise<PageState> =>
	open().evaluate(() => {
		const ROUTE = "#/pair?id=";
		const TOOL_OF: Readonly<Record<string, string>> = {
			Entities: "entities-uniqueness",
			Utils: "utils-uniqueness",
			Component: "component-uniqueness",
		};
		const KIND_OF = new Map([
			["partial", "duplicatedPart"],
			["group", "groupOfDuplicates"],
		]);
		const textOf = (element: Element | null | undefined): string => String(element?.textContent ?? "").replace(/\s+/g, " ").trim();
		// The CLI block is the rule's message BYTE FOR BYTE: a group's message has
		// lines, so its text is read as written (only the outer edges trimmed).
		const rawTextOf = (element: Element | null | undefined): string =>
			String(element?.textContent ?? "").replace(/\u00a0/gu, " ").replace(/\r\n/gu, "\n").trim();
		const idOf = (href: string | null): string =>
			String(href ?? "").startsWith(ROUTE) ? decodeURIComponent(String(href).slice(ROUTE.length)) : "";
		const kindOf = (id: string): string => {
			const [prefix] = id.split(":");

			return KIND_OF.get(prefix) ?? prefix ?? "";
		};
		const placeOf = (printed: string): { path: string; line: number } => {
			const at = printed.lastIndexOf(":");
			const line = Number(printed.slice(at + 1));
			const placed = at > 0 && printed.length > at + 1 && Number.isFinite(line);

			return placed ? { path: printed.slice(0, at), line } : { path: printed, line: 0 };
		};
		const sidesOf = (id: string): { name: string; path: string; line: number }[] => {
			const bare = id.slice(id.indexOf(":") + 1).replace(/^canonical:/u, "");

			return (bare.includes("=>") ? bare.split("=>") : [bare, bare]).map((side) => {
				const at = side.indexOf("#");
				const rest = at < 0 ? "" : side.slice(at + 1);
				const line = /^([0-9]+)#/u.exec(rest);

				return { name: rest.replace(/^[0-9]+#/u, ""), path: at < 0 ? side : side.slice(0, at), line: Number(line?.[1] ?? 0) };
			});
		};
		/** A rendered `path#name` attribute: the full place, never an ellipsised cell. */
		const entityOf = (value: string | null): { path: string; name: string } => {
			const text = String(value ?? "");
			// The FIRST `#` separates the file from the entity: an entity name may
			// itself carry a `#` (`isWithin#anon@23`), so a last-`#` split loses it.
			const at = text.indexOf("#");

			return at < 0 ? { path: text, name: "" } : { path: text.slice(0, at), name: text.slice(at + 1) };
		};
		// A row states BOTH sides its own way: the left and right finding places are
		// read from the row's data attributes, the locations from the printed cell.
		// The route id says what this row IS; a group's id names only its anchor, so
		// a right side taken from the id would name the anchor twice.
		const tableRow = (row: Element): ListRow => {
			const cell = (name: string): Element | null => row.querySelector(`:scope > [data-testid="cell-${name}"]`);
			const id = row.getAttribute("data-finding-id") ?? "";
			const place = (side: string): { path: string; line: number } => placeOf(textOf(cell(side)?.querySelector("code")));
			const left = entityOf(row.getAttribute("data-a"));
			const right = entityOf(row.getAttribute("data-b"));

			return {
				id,
				kind: kindOf(id),
				badge: textOf(cell("kind")),
				score: Number(textOf(cell("score"))),
				left: { name: left.name, ...place("a") },
				right: { name: right.name, ...place("b") },
			};
		};
		const compactRow = (anchor: Element): ListRow => {
			const id = idOf(anchor.getAttribute("href"));
			const sides = sidesOf(id);
			const parts = [...(anchor.firstElementChild?.children ?? [])].map(textOf);
			const score = parts[parts.length - 1];
			const left = entityOf(anchor.getAttribute("data-a"));
			const right = entityOf(anchor.getAttribute("data-b"));

			return {
				id,
				kind: kindOf(id),
				badge: parts[0] ?? "",
				score: score === undefined ? 0 : Number(score),
				left: { name: left.name || (sides[0]?.name ?? ""), path: left.path || (sides[0]?.path ?? ""), line: sides[0]?.line ?? 0 },
				right: { name: right.name || (sides[1]?.name ?? ""), path: right.path || (sides[1]?.path ?? ""), line: sides[1]?.line ?? 0 },
			};
		};
		const table = [...document.querySelectorAll('[data-testid="finding-row"]')];
		const listAnchors = [...document.querySelectorAll(`a[href*="${ROUTE}"]`)].filter(
			(anchor) => anchor.closest('[data-testid="pair-panel"]') === null,
		);
		const rows = table.length > 0 ? table.map(tableRow) : listAnchors.map(compactRow);
		const hash = location.hash;
		const openId = hash.startsWith(ROUTE) ? decodeURIComponent(hash.slice(ROUTE.length)) : "";
		const sides = sidesOf(openId);
		const place = (side: "a" | "b"): { path: string; line: number } =>
			placeOf(textOf(document.querySelector(`[data-testid="pair-loc-${side}"] code`)));
		const switcher = document.querySelector('[data-testid="member-switcher"]');
		// A tab's printed path is ellipsised; its data attributes hold the FULL place.
		const members = [...(switcher?.querySelectorAll('[data-testid="member-tab"]') ?? [])].map((tab, at) => {
			const placeId = String(tab.getAttribute("data-member") ?? "");
			const cut = placeId.lastIndexOf("#");
			const fallback = placeOf(textOf(tab.querySelector("span")).split(" · ")[0] ?? "");
			const line = Number(tab.getAttribute("data-line"));

			return {
				index: at + 1,
				name: cut < 0 ? textOf(tab.querySelector("strong")) : placeId.slice(cut + 1),
				path: cut < 0 ? fallback.path : placeId.slice(0, cut),
				line: Number.isFinite(line) && line > 0 ? line : fallback.line,
				score: Number(tab.getAttribute("data-score")),
			};
		});
		const lanes = [...document.querySelectorAll('[data-testid="pair-connections"] li')].map((lane) =>
			String(lane.getAttribute("data-label") ?? "").trim(),
		);
		const breakdown: ScorePart[] = [...document.querySelectorAll('button[data-testid^="mode-"]')].map((button) => ({
			id: String(button.getAttribute("data-testid")).slice("mode-".length),
			score: Number(button.getAttribute("data-score")),
		}));
		const active = document.querySelector('button[data-testid^="mode-"][aria-pressed="true"]');
		const activeTab = active === null ? "" : String(active.getAttribute("data-testid")).slice("mode-".length);
		const marked =
			[...document.querySelectorAll(`a[href*="${ROUTE}"][aria-current], a[href*="${ROUTE}"][aria-selected]`)].find(
				(anchor) => anchor.closest('[data-testid="pair-panel"]') === null,
			) ?? null;
		// The open group's right side is the member its ACTIVE tab names; a plain
		// pair has no tabs and states its right side in the route id.
		const chosenTab = [...(switcher?.querySelectorAll('[data-testid="member-tab"]') ?? [])].find(
			(tab) => tab.getAttribute("aria-current") === "true",
		);
		const chosen = entityOf(chosenTab?.getAttribute("data-member") ?? null);
		const linesIn = (side: "a" | "b"): string[] =>
			[...document.querySelectorAll(`[data-testid="diff-column-${side}"] [data-testid="diff-row"]`)].map(textOf);

		const main = document.querySelector("main");
		const first = table[0] ?? listAnchors[0] ?? null;
		let node = first?.parentElement ?? null;
		let scrollOwner = "page";
		// THE LIST OWNS ITS SCROLL when its container IS a scroller (its height is
		// the open panel's, whatever the number of rows): a short list has nothing
		// to scroll right now, but the page must not scroll in its place.
		while (node !== null && node !== main && node !== document.body) {
			const style = getComputedStyle(node);
			if (style.overflowY === "auto" || style.overflowY === "scroll") {
				scrollOwner = "list";
				break;
			}
			node = node.parentElement;
		}

		return {
			tool: Object.entries(TOOL_OF).find(([prefix]) => document.title.startsWith(prefix))?.[1] ?? "",
			location: hash,
			rows,
			badge: textOf(document.querySelector('[data-testid="pair-panel"] > header > span')),
			kind: openId === "" ? "" : kindOf(openId),
			left: { name: sides[0]?.name ?? "", ...place("a") },
			right: { name: chosen.name || (sides[1]?.name ?? ""), ...place("b") },
			cli: rawTextOf(document.querySelector('[data-testid="pair-cli"]')),
			breakdown,
			members,
			switcherLabel: textOf(switcher?.firstElementChild),
			lanes,
			activeTab,
			selectedRowId: marked === null ? "" : idOf(marked.getAttribute("href")),
			scrollOwner,
			duplicates: { left: linesIn("a"), right: linesIn("b") },
		} as PageState;
	});

/** The page's pager, as it states itself: which page it is on and how many there are. */
const pagerOf = (): Promise<{ readonly page: number; readonly pages: number } | null> =>
	open().evaluate(() => {
		const pager = document.querySelector('[data-testid="pager"]');

		return pager === null
			? null
			: { page: Number(pager.getAttribute("data-page")), pages: Number(pager.getAttribute("data-pages")) };
	});

/** Go to the list's first page, when the list is paginated. */
const firstPage = async (): Promise<void> => {
	const paged = await open().evaluate(() => {
		const pager = document.querySelector('[data-testid="pager"]');
		if (pager === null) return false;
		if (pager.getAttribute("data-page") === "1") return true;
		const one = [...pager.children].find((control) => String(control.textContent ?? "").trim() === "1");
		if (!(one instanceof HTMLElement)) return false;
		one.click();

		return true;
	});
	if (paged) {
		await open()
			.waitForFunction(() => document.querySelector('[data-testid="pager"]')?.getAttribute("data-page") === "1", null, {
				timeout: 10_000,
			})
			.catch(() => undefined);
	}
};

/** Walk the list forward from its first page to `target`. */
const goToPage = async (target: number): Promise<void> => {
	await firstPage();
	const info = await pagerOf();
	if (info === null) return;
	const last = Math.max(1, Math.min(target, info.pages));
	for (let at = 1; at < last; at += 1) {
		await open().click('[data-testid="pager-next"]');
		await open().waitForFunction(
			(previous) => Number(document.querySelector('[data-testid="pager"]')?.getAttribute("data-page")) === previous + 1,
			at,
			{ timeout: 10_000 },
		);
	}
};

/**
 * EVERY row the list holds, across its pages: the findings table shows one page
 * of it at a time, and the model answers for the whole list, not for the page
 * that happens to be open. The list returns to the page it was on.
 */
const collectRows = async (): Promise<ListRow[]> => {
	const start = (await pagerOf())?.page ?? 1;
	await firstPage();
	const rows: ListRow[] = [];
	let perPage = 0;
	for (let guard = 0; guard < 1000; guard += 1) {
		const drawn = (await readPage()).rows;
		if (perPage === 0) perPage = drawn.length;
		rows.push(...drawn);
		const info = await pagerOf();
		if (info === null || info.page >= info.pages) break;
		await open().click('[data-testid="pager-next"]');
		await open().waitForFunction(
			(previous) => Number(document.querySelector('[data-testid="pager"]')?.getAttribute("data-page")) === previous + 1,
			info.page,
			{ timeout: 10_000 },
		);
	}
	// The list returns to the opening finding's own page (a selected row must be
	// rendered, or "which row is open" would read as none); otherwise to the page
	// the reader was on.
	const selected = await open().evaluate(() => {
		const route = "#/pair?id=";

		return location.hash.startsWith(route) ? decodeURIComponent(location.hash.slice(route.length)) : "";
	});
	const index = selected === "" ? -1 : rows.findIndex((row) => row.id === selected);
	const size = Math.max(1, perPage === 0 ? rows.length : perPage);
	await goToPage(index < 0 ? start : Math.floor(index / size) + 1);

	return rows;
};

/** The whole page state after one action: every list row and the screen's own facts. */
const snapshot = async (): Promise<PageState> => {
	const rows = await collectRows();
	const state = await readPage();

	return { ...state, rows };
};

const showFindings = async (): Promise<void> => {
	await open().evaluate(() => {
		location.hash = "#/findings";
	});
	// A run with no findings draws no row: the screen is ready when its tab says so.
	await open().waitForFunction(
		() =>
			document.querySelector('[data-testid="tab-findings"][aria-selected="true"]') !== null ||
			document.querySelector('[data-testid="finding-row"]') !== null,
		null,
		{ timeout: LOAD_TIMEOUT },
	);
};

const openPage = async (): Promise<void> => {
	if (browser !== null) return;
	browser = await chromium.launch();
	page = await browser.newPage();
	await page.goto(`file://${String(data.file)}?v=${String(Date.now())}`, { waitUntil: "load", timeout: LOAD_TIMEOUT });
	await showFindings();
};

/** Wait until the pair panel on screen is the pair the address names. */
const onPairAddress = (timeout: number): Promise<unknown> =>
	open().waitForFunction(
		() => {
			const panel = document.querySelector('[data-testid="pair-panel"]');
			const at = location.hash.indexOf("id=");
			const address = at < 0 ? "" : decodeURIComponent(location.hash.slice(at + 3));

			return panel !== null && panel.getAttribute("data-finding-id") === address;
		},
		null,
		{ timeout },
	);

const openFinding = async (id: string): Promise<void> => {
	const clicked = await open().evaluate((value) => {
		const route = "#/pair?id=";
		const anchor = [...document.querySelectorAll(`a[href*="${route}"]`)]
			.filter((candidate) => candidate.closest('[data-testid="pair-panel"]') === null)
			.find((candidate) => decodeURIComponent(String(candidate.getAttribute("href")).slice(route.length)) === value);
		if (!(anchor instanceof HTMLElement)) return false;
		anchor.click();

		return true;
	}, id);
	if (!clicked)
		await open().evaluate((value) => {
			location.hash = `#/pair?id=${encodeURIComponent(value)}`;
		}, id);
	await onPairAddress(30_000);
};

const selectMember = async (index: number): Promise<void> => {
	const tabs = open().locator('[data-testid="member-switcher"] [data-testid="member-tab"]');
	const count = await tabs.count();
	if (count < index) throw new Error(`the open view has ${count} member tab(s); there is no member ${index}`);
	await tabs.nth(index - 1).click();
	await onPairAddress(3_000).catch(() => undefined);
};

const switchTab = async (name: string): Promise<void> => {
	const key = `mode-${String(name).toLowerCase()}`;
	const tab = open().locator(`[data-testid="${key}"]`);
	if ((await tab.count()) === 0) throw new Error(`the open view has no \`${String(name)}\` category tab`);
	await tab.first().click();
	await open().waitForFunction(
		(id) => document.querySelector(`[data-testid="${id}"]`)?.getAttribute("aria-pressed") === "true",
		key,
		{ timeout: 10_000 },
	);
};

const ACTIONS = new Map<string, (arg: string | number | undefined) => Promise<void>>([
	["open", (arg) => openFinding(String(arg))],
	["select", (arg) => selectMember(Number(arg))],
	["tab", (arg) => switchTab(String(arg))],
	["reset", () => showFindings()],
]);

const reply = (id: number, message: { ok: boolean; value?: PageState; error?: string }): void => {
	port.postMessage({ id, ...message });
	Atomics.store(flag, 0, 1);
	Atomics.notify(flag, 0);
};

port.on("message", async (raw: unknown) => {
	const request = raw as DriverRequest;
	try {
		if (request.command === "close") {
			if (browser !== null) await browser.close();
			reply(request.id, { ok: true });

			return;
		}
		await openPage();
		const action = ACTIONS.get(request.command);
		if (action !== undefined) await action(request.arg);
		reply(request.id, { ok: true, value: await snapshot() });
	} catch (error) {
		reply(request.id, { ok: false, error: error instanceof Error ? error.message : String(error) });
	}
});
