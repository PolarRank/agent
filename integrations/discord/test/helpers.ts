import { SELF } from "cloudflare:test";
import { vi } from "vitest";
import { PRIVATE_JWK } from "./keys.ts";

export const APP_ID = "1000000000000000001";
export const MANAGE_GUILD = "32";
export const MEMBER = "2048";
export const KEY = "rp_live_testkeytestkeytestkeytestkey12";

let next = 0;
/** Fresh ids per test, because stored connections outlive a test. */
export const newId = () => `20000000000000${String(++next).padStart(5, "0")}`;

export async function signed(path: string, payload: unknown, { timestamp = Math.floor(Date.now() / 1000), tamper = (b: string) => b } = {}) {
	const body = JSON.stringify(payload);
	const key = await crypto.subtle.importKey("jwk", PRIVATE_JWK, "Ed25519", false, ["sign"]);
	const signature = new Uint8Array(await crypto.subtle.sign("Ed25519", key, new TextEncoder().encode(timestamp + body)));
	return SELF.fetch(`https://discord.test${path}`, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			"x-signature-timestamp": String(timestamp),
			"x-signature-ed25519": [...signature].map((b) => b.toString(16).padStart(2, "0")).join(""),
		},
		body: tamper(body),
	});
}

export interface Who { user: string; guild?: string; permissions?: string; installed?: boolean }

const from = ({ user, guild, permissions = MEMBER, installed = true }: Who) => ({
	id: newId(),
	application_id: APP_ID,
	token: `token-${newId()}`,
	...(guild
		? { guild_id: guild, member: { user: { id: user }, permissions }, authorizing_integration_owners: installed ? { 0: guild } : { 1: user } }
		: { user: { id: user }, authorizing_integration_owners: { 1: user } }),
});

export interface Reply { type: number; data: { flags?: number; content?: string; embeds?: Array<{ title: string; description: string }>; custom_id?: string; components?: unknown[] } }

export async function command(who: Who, name: string, options: Record<string, string | boolean> = {}) {
	const i = { ...from(who), type: 2, data: { name: "polarrank", options: [{ type: 1, name, options: Object.entries(options).map(([n, value]) => ({ name: n, value })) }] } };
	const r = await signed("/interactions", i);
	return { status: r.status, token: i.token, reply: await r.json<Reply>() };
}

export async function submit(who: Who, target: "user" | "guild", key: string) {
	const i = { ...from(who), type: 5, data: { custom_id: `connect:${target}`, components: [{ type: 18, component: { type: 4, custom_id: "api_key", value: key } }] } };
	const r = await signed("/interactions", i);
	return { status: r.status, token: i.token, reply: await r.json<Reply>() };
}

// ── Polar Rank and Discord, as the Worker sees them ──

export const SITE = { id: "3c9e7b1a-5d2f-4e8a-b6c4-0f1e2d3c4b5a", name: "Acme", url: "https://acme.com" };

export const CHECK = {
	site: "acme.com", recommended_in: "1 of 6", engines: ["ChatGPT", "Gemini", "Perplexity"],
	questions: [
		{ question: "best invoicing software", recommended_by: [], named_instead: ["FreshBooks", "Wave"] },
		{ question: "invoicing for freelancers", recommended_by: ["Gemini"], named_instead: ["Bonsai"] },
	],
	report: "https://polarrank.ai/check/abc123", next: "Track this weekly.",
};

const row = (question: string, engine: string, recommended: boolean | null, other_brands: string[]) =>
	({ question, engine, answered: 1, named: 0, recommended, named_brands: [], other_brands, citation_urls: [], site_citation_urls: [] });

export const SNAPSHOT = {
	site_id: SITE.id, status: "available", checked_at: "2026-12-21T09:00:00.000Z", check_id: "c1", recommended: 1, total: 3,
	monitoring: { weekly: true, due_at: null, question_limit: 5, engines: ["chatgpt", "gemini"], history: true },
	rows: [
		row("best invoicing software", "chatgpt", false, ["Wave", "FreshBooks"]),
		row("best invoicing software", "gemini", false, ["FreshBooks"]),
		row("invoicing for freelancers", "chatgpt", null, []),
		row("invoicing for freelancers", "gemini", true, ["Bonsai"]),
	],
};

type Tool = (args: Record<string, unknown>) => unknown;
export class Refusal { constructor(readonly text: string) {} }

export interface Call { endpoint: string; tool: string; args: Record<string, unknown>; key: string }

/** Replaces every outgoing request. Anything not expected here fails the test instead of reaching the internet. */
export function upstream() {
	const calls: Call[] = [];
	const edits: Array<{ token: string; message: Reply["data"] & { allowed_mentions: unknown } }> = [];
	const state = {
		/** Tool answers by endpoint (`saved` or `live`) and name. A function may return a Response to answer below MCP. */
		tools: {
			"saved polarrank_whoami": () => ({ workspace: { id: "w1", name: "Acme Inc", plan: "pro" }, plan: {} }),
			"saved polarrank_sites_list": () => ({ sites: [SITE] }),
			"saved get_visibility_snapshot": () => SNAPSHOT,
			"saved check_ai_visibility": () => CHECK,
		} as Record<string, Tool>,
		/** Statuses Discord answers message edits with, first to last; then 200. */
		editStatuses: [] as number[],
	};
	vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
		const url = String(input);
		const body = JSON.parse(String(init?.body));
		const edit = url.match(/^https:\/\/discord\.com\/api\/v10\/webhooks\/(\d+)\/([^/]+)\/messages\/@original$/);
		if (edit && init?.method === "PATCH" && edit[1] === APP_ID) {
			const status = state.editStatuses.shift() ?? 200;
			if (status === 200) edits.push({ token: edit[2]!, message: body });
			return new Response("{}", { status });
		}
		const endpoint = { "https://polarrank.ai/api/mcp/monitor": "saved", "https://polarrank.ai/api/mcp": "live" }[url];
		if (!endpoint) throw new Error(`unexpected request to ${url}`);
		const { name, arguments: args } = body.params;
		calls.push({ endpoint, tool: name, args, key: new Headers(init?.headers).get("authorization")!.replace("Bearer ", "") });
		const tool = state.tools[`${endpoint} ${name}`];
		if (!tool) throw new Error(`unexpected tool ${endpoint} ${name}`);
		const data = await tool(args);
		if (data instanceof Response) return data;
		const result = data instanceof Refusal
			? { isError: true, content: [{ type: "text", text: data.text }] }
			: { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data };
		return Response.json({ jsonrpc: "2.0", id: 1, result });
	});
	return {
		calls, edits, state,
		/** The newest text shown in place of a deferred reply, once `count` edits have arrived. */
		async shown(token: string, count = 1) {
			const mine = () => edits.filter((e) => e.token === token);
			await vi.waitFor(() => { if (mine().length < count) throw new Error(`${mine().length} of ${count} edits`); }, { timeout: 5_000 });
			const { message } = mine().at(-1)!;
			return { message, text: [message.content, ...(message.embeds ?? []).flatMap((e) => [e.title, e.description])].join("\n") };
		},
	};
}

export type Upstream = ReturnType<typeof upstream>;

/** Connect through the real form, and wait until the key is stored. */
export async function connect(up: Upstream, who: Who, target: "user" | "guild" = "user", key = KEY) {
	const { token } = await submit(who, target, key);
	return (await up.shown(token)).text;
}
