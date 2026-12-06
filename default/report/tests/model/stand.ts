// ── THE REAL PAGE, IN A REAL BROWSER ────────────────────────────────────────
//
// `PageModel` is synchronous and a browser is not. The page therefore lives in
// a worker thread (the BUILT `dist/browser-driver.js`) and this runner speaks to
// it through a blocking link — a shared flag plus a message port — so every call
// returns only after the page has answered.
//
// The pages are the REAL reports under `apps/Jabberwock/reports/`: they are read
// where they live and never copied into the package. The messages of the SAME
// run are read from `eslint.json`, written by the one `eslint .` that wrote the
// pages; `MD_CODE_ESLINT_REPORT` may point a test at that run explicitly.

import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { MessageChannel, Worker, receiveMessageOnPort } from "node:worker_threads";

import { createBrowserModel } from "@md-code/sections/default/report/page-model/browser-model";
import type { BrowserModel, PageLink, PageState } from "@md-code/sections/default/report/page-model/browser-model";
import { ruleIdOf } from "@md-code/sections/default/report/page-model/cli-model";
import type { EslintFile, PageModel, ToolName } from "@md-code/sections/default/report/page-model/types";

/** The stand's own folder: the run's report and the three pages live here. */
const STAND_REPORTS = join("apps", "Jabberwock", "reports");
// ONE RUN: the pages beside this file are written by the same `eslint .` that
// writes this JSON, so a page and its messages always belong together.
const REPORT = join(STAND_REPORTS, "eslint.json");
const PAGES: Readonly<Record<ToolName, string>> = {
	"entities-uniqueness": "entities-overview.html",
	"utils-uniqueness": "utils-overview.html",
	"component-uniqueness": "component-overview.html",
};
const ANSWER_TIMEOUT = 300_000;

/** The variable that points both suites at one run's JSON. */
export const REPORT_ENV = "MD_CODE_ESLINT_REPORT";

/** The repository root: the first folder above the working directory holding the stand. */
const rootOf = (): string => {
	let dir = process.cwd();
	while (!existsSync(join(dir, STAND_REPORTS))) {
		const parent = dirname(dir);
		if (parent === dir) throw new Error(`no ${STAND_REPORTS} above ${process.cwd()}`);
		dir = parent;
	}

	return dir;
};

/** The report path the suites read: the env override, else the baseline run's JSON. */
export const reportPath = (): string => {
	const override = process.env[REPORT_ENV];
	if (override === undefined || override === "") return join(rootOf(), REPORT);

	return isAbsolute(override) ? override : resolve(rootOf(), override);
};

/** The real ESLint JSON report of the baseline run. */
export const readEslintReport = (): readonly EslintFile[] =>
	JSON.parse(readFileSync(reportPath(), "utf8")) as readonly EslintFile[];

/**
 * The run a tool's page belongs to: a page that lists rows while the report
 * states none (or the other way round) is not the page of that report. That is
 * the defect these suites exist for, so it fails here with its own words.
 */
export const assertSameRun = (tool: ToolName, report: readonly EslintFile[], page: PageModel): void => {
	const ruleId = ruleIdOf(tool);
	const messages = report.reduce(
		(sum, file) => sum + file.messages.filter((message) => message.ruleId === ruleId).length,
		0,
	);
	const rows = page.getFindingsList().length;
	if ((messages === 0) !== (rows === 0)) {
		throw new Error(
			`the ${tool} report (${reportPath()}) states ${String(messages)} message(s) but ${PAGES[tool]} lists ${String(rows)} row(s): the page and the report are not the same run`,
		);
	}
};

/** One answer of the page driver. */
interface DriverReply {
	readonly ok: boolean;
	readonly value?: PageState;
	readonly error?: string;
}

/** The blocking link to one page in one browser, and the way to close it. */
const linkTo = (pageFile: string): { link: PageLink; stop: () => Promise<void> } => {
	const sab = new SharedArrayBuffer(4);
	const flag = new Int32Array(sab);
	const { port1, port2 } = new MessageChannel();
	const worker = new Worker(new URL("../../../../dist/browser-driver.js", import.meta.url), {
		workerData: { sab, port: port2, file: pageFile },
		transferList: [port2],
	});
	let nextId = 0;

	const request = (command: string, arg?: string | number): DriverReply => {
		nextId += 1;
		port1.postMessage({ id: nextId, command, arg });
		const started = Date.now();
		while (Atomics.load(flag, 0) === 0) {
			Atomics.wait(flag, 0, 0, 250);
			if (Date.now() - started > ANSWER_TIMEOUT) {
				throw new Error(`the page did not answer \`${command}\` in ${String(ANSWER_TIMEOUT)} ms`);
			}
		}
		Atomics.store(flag, 0, 0);
		const received = receiveMessageOnPort(port1);
		if (received === undefined) throw new Error(`the page sent no answer to \`${command}\``);

		return received.message as DriverReply;
	};

	const ask = (command: string, arg?: string | number): PageState => {
		const reply = request(command, arg);
		if (!reply.ok) throw new Error(reply.error ?? `the page failed \`${command}\``);
		if (reply.value === undefined) throw new Error(`\`${command}\` answered without a page state`);

		return reply.value;
	};

	const stop = async (): Promise<void> => {
		try {
			request("close");
		} finally {
			await worker.terminate();
		}
	};

	return { link: { ask }, stop };
};

/** One open page of a tool: its model, a reset to the findings list, and close. */
export interface Stand {
	readonly model: BrowserModel;
	/** Return to the findings list; every test starts from there. */
	readonly reset: () => void;
	readonly close: () => Promise<void>;
}

/** Launch Chromium, open one page file and build the browser model over its rendered view. */
export const openPageModel = (pageFile: string): Stand => {
	const { link, stop } = linkTo(pageFile);
	try {
		link.ask("ready");
	} catch (error) {
		void stop();
		throw error;
	}
	const model = createBrowserModel(link);

	return {
		model,
		reset: () => {
			link.ask("reset");
			model.invalidate();
		},
		close: stop,
	};
};

/** Launch Chromium, open the real page of a tool and build the browser model. */
export const openStand = async (tool: ToolName): Promise<Stand> =>
	openPageModel(join(rootOf(), STAND_REPORTS, PAGES[tool]));

/** Open a tool's page, run the test body against its model, close the browser. */
export const withStandPage = async (
	tool: ToolName,
	fn: (model: PageModel) => void | Promise<void>,
): Promise<void> => {
	const stand = await openStand(tool);
	try {
		await fn(stand.model);
	} finally {
		await stand.close();
	}
};
