// The page model: one read interface, two models.
//
//   types.ts          — the contract every test is written against.
//   cli-message.ts    — the one place the uniqueness message grammar is parsed.
//   cli-model.ts      — answers from the real ESLint JSON report.
//   paths.ts          — the stand's paths, sides and finding keys.
//   browser-model.ts  — answers from the real page in a real browser.
//   browser-driver.mjs — the driver its page lives behind (see tests/model).
//
// The report the page embeds is never a model of itself.

export type {
	EslintFile,
	EslintMessage,
	GroupMember,
	ListRow,
	PageModel,
	PairSideName,
	ReadModel,
	ScorePart,
	Side,
	ToolName,
} from "./types";
export type { GroupSide, MessageKind, ParsedGroupMessage, ParsedMessage } from "./cli-message";
export { parseGroupMessage, parseMessage } from "./cli-message";
export { createCliModel, ruleIdOf } from "./cli-model";
export { createBrowserModel } from "./browser-model";
export type { BrowserModel, PageLink, PageState } from "./browser-model";
