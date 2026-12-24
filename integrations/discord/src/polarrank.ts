/**
 * Polar Rank's hosted MCP server, called as plain JSON-RPC: it is stateless and answers in JSON, so one POST is one
 * tool call. `/api/mcp/monitor` only reads saved results, whatever the key allows; `/api/mcp` can start a new check.
 */
export const POLARRANK = "https://polarrank.ai";
const ENDPOINT = { saved: `${POLARRANK}/api/mcp/monitor`, live: `${POLARRANK}/api/mcp` } as const;

/** Reads must finish inside the 30 seconds a Worker gets after it has answered Discord. */
const READ_TIMEOUT_MS = 10_000;
/** A new check asks several AI engines several questions. Polar Rank's own limit is about five minutes. */
const CHECK_TIMEOUT_MS = 310_000;

/** The key is missing, malformed or revoked. */
export class KeyRejected extends Error {}
/** Polar Rank answered, and said no. The message is written for people. */
export class ToolRefused extends Error {}
/** Polar Rank could not be reached, was too slow, or answered with something we do not understand. */
export class Unavailable extends Error {}
export class RateLimited extends Error {}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

async function callTool(endpoint: keyof typeof ENDPOINT, key: string, name: string, args: Json, timeoutMs = READ_TIMEOUT_MS): Promise<Json> {
	let response: Response;
	let body: unknown;
	try {
		response = await fetch(ENDPOINT[endpoint], {
			method: "POST",
			headers: { authorization: `Bearer ${key}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
			body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
			redirect: "manual",
			signal: AbortSignal.timeout(timeoutMs),
		});
		body = await response.json();
	} catch (e) {
		throw new Unavailable(`${name}: ${e instanceof Error ? e.name : "failed"}`);
	}
	if (response.status === 401) throw new KeyRejected();
	if (response.status === 429) throw new RateLimited();
	const result = isObject(body) ? body.result : undefined;
	if (!response.ok || !isObject(result)) throw new Unavailable(`${name}: HTTP ${response.status}`);
	if (result.isError) {
		const text = Array.isArray(result.content) && isObject(result.content[0]) ? result.content[0].text : undefined;
		throw new ToolRefused(typeof text === "string" ? text : "Polar Rank refused the request.");
	}
	if (!isObject(result.structuredContent)) throw new Unavailable(`${name}: no structured content`);
	return result.structuredContent;
}

// ── Answers, checked field by field: a changed API must fail loudly instead of showing "undefined". ──

function bad(path: string): never {
	throw new Unavailable(`unexpected answer at ${path}`);
}
const string = (v: unknown, path: string) => (typeof v === "string" ? v : bad(path));
const number = (v: unknown, path: string) => (typeof v === "number" ? v : bad(path));
const list = <T>(v: unknown, path: string, item: (v: unknown, path: string) => T): T[] =>
	Array.isArray(v) ? v.map((x, i) => item(x, `${path}[${i}]`)) : bad(path);
const object = (v: unknown, path: string) => (isObject(v) ? v : bad(path));

export interface Check {
	site: string;
	recommendedIn: string;
	engines: string[];
	questions: Array<{ question: string; recommendedBy: string[]; namedInstead: string[] }>;
	reportUrl: string;
}

export function parseCheck(d: Json): Check {
	return {
		site: string(d.site, "site"),
		recommendedIn: string(d.recommended_in, "recommended_in"),
		engines: list(d.engines, "engines", string),
		questions: list(d.questions, "questions", (v, p) => {
			const q = object(v, p);
			return {
				question: string(q.question, `${p}.question`),
				recommendedBy: list(q.recommended_by, `${p}.recommended_by`, string),
				namedInstead: list(q.named_instead, `${p}.named_instead`, string),
			};
		}),
		reportUrl: string(d.report, "report"),
	};
}

export interface Site { id: string; name: string; url: string }

export type Snapshot =
	| { status: "unavailable"; reason: string }
	| {
		status: "available";
		recommended: number;
		total: number;
		checkedAt: Date;
		weekly: boolean;
		/** `recommended` is null when that engine gave no answer. */
		rows: Array<{ question: string; engine: string; recommended: boolean | null; otherBrands: string[] }>;
	};

export function parseSnapshot(d: Json): Snapshot {
	if (d.status === "unavailable") return { status: "unavailable", reason: string(d.reason, "reason") };
	if (d.status !== "available") return bad("status");
	const checkedAt = new Date(string(d.checked_at, "checked_at"));
	if (Number.isNaN(checkedAt.getTime())) bad("checked_at");
	return {
		status: "available",
		recommended: number(d.recommended, "recommended"),
		total: number(d.total, "total"),
		checkedAt,
		weekly: object(d.monitoring, "monitoring").weekly === true,
		rows: list(d.rows, "rows", (v, p) => {
			const r = object(v, p);
			return {
				question: string(r.question, `${p}.question`),
				engine: string(r.engine, `${p}.engine`),
				recommended: r.recommended === null || typeof r.recommended === "boolean" ? r.recommended : bad(`${p}.recommended`),
				otherBrands: list(r.other_brands, `${p}.other_brands`, string),
			};
		}),
	};
}

/** The name of the workspace a key belongs to. Throws KeyRejected if the key does not work. */
export async function workspaceName(key: string): Promise<string> {
	const d = await callTool("saved", key, "polarrank_whoami", {});
	return string(object(d.workspace, "workspace").name, "workspace.name");
}

export async function sites(key: string): Promise<Site[]> {
	const d = await callTool("saved", key, "polarrank_sites_list", {});
	return list(d.sites, "sites", (v, p) => {
		const s = object(v, p);
		return { id: string(s.id, `${p}.id`), name: string(s.name, `${p}.name`), url: string(s.url, `${p}.url`) };
	});
}

export const snapshot = async (key: string, siteId: string) =>
	parseSnapshot(await callTool("saved", key, "get_visibility_snapshot", { site_id: siteId }));

/** The latest saved check of a website in the workspace. Throws ToolRefused if there is none. Never starts one. */
export const savedCheck = async (key: string, host: string) =>
	parseCheck(await callTool("saved", key, "check_ai_visibility", { url: host }));

/** The latest saved check, or a new one, which takes minutes and counts toward the workspace's daily limit. */
export const freshCheck = async (key: string, host: string) =>
	parseCheck(await callTool("live", key, "check_ai_visibility", { url: host }, CHECK_TIMEOUT_MS));
