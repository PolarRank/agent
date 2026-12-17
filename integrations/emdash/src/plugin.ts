/**
 * Polar Rank for EmDash.
 *
 * Polar Rank publishes articles into this site through one public route,
 * `POST /_emdash/api/plugins/polarrank/publish`. Every request is signed with
 * the site's signing secret (generated on the plugin's settings page and pasted
 * into Polar Rank): `X-PolarRank-Signature: sha256=<hex HMAC-SHA256 of
 * "<timestamp>.<raw body>">` with `X-PolarRank-Timestamp` in Unix seconds.
 * Unsigned, mis-signed and stale (over 5 minutes) requests are refused before
 * anything is read or written.
 *
 * Actions: `ping` (check the connection), `upsert` (create or update a post from
 * Markdown, optionally publishing it), `unpublish` and `status`. Posts are found
 * again by Polar Rank's article id, so a retried delivery updates the same post
 * instead of creating a second one.
 */
import type { BlockResponse } from "@emdash-cms/blocks";
import { markdownToPortableText } from "emdash/client";
import { pluginRoute, type PluginContext, type SandboxedPlugin } from "emdash/plugin";

export const MAX_SKEW_SECONDS = 300;
const DEFAULT_COLLECTION = "posts";
const BODY_FIELD_PREFERENCE = ["content", "body"];
const EXCERPT_FIELD_PREFERENCE = ["excerpt", "summary", "description"];

// ── Signature ──

const encoder = new TextEncoder();

function toHex(bytes: ArrayBuffer): string {
	return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** `sha256=<hex>` over `<timestamp>.<body>`, the same scheme as Polar Rank's webhook connector. */
export async function sign(secret: string, timestamp: string, body: string): Promise<string> {
	const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
	return `sha256=${toHex(await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${body}`)))}`;
}

function sameString(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

type Verdict = { ok: true } | { ok: false; code: "BAD_SIGNATURE" | "STALE_REQUEST"; message: string };

export async function verify(secret: string, timestamp: string | undefined, signature: string | undefined, body: string, nowSeconds: number): Promise<Verdict> {
	if (!timestamp || !signature || !/^\d{1,12}$/.test(timestamp)) {
		return { ok: false, code: "BAD_SIGNATURE", message: "Missing or malformed X-PolarRank-Timestamp or X-PolarRank-Signature." };
	}
	if (!sameString(await sign(secret, timestamp, body), signature.trim().toLowerCase())) {
		return { ok: false, code: "BAD_SIGNATURE", message: "The signature does not match this site's signing secret." };
	}
	if (Math.abs(nowSeconds - Number(timestamp)) > MAX_SKEW_SECONDS) {
		return { ok: false, code: "STALE_REQUEST", message: "The request is older than 5 minutes." };
	}
	return { ok: true };
}

// ── Payload ──

// Hand-written rather than zod: the registry caps the backend bundle at 128 KB and zod alone is half of that.

interface Article {
	id: string;
	title: string;
	slug?: string;
	markdown: string;
	excerpt?: string;
	metaTitle?: string;
	metaDescription?: string;
	status: "draft" | "publish";
}

type Payload =
	| { action: "ping" }
	| { action: "upsert"; article: Article; remoteId?: string }
	| { action: "unpublish"; remoteId: string }
	| { action: "status"; remoteId: string };

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The parsed payload, or the first problem with it as "<path>: <reason>". */
export function parsePayload(input: unknown): { ok: true; data: Payload } | { ok: false; message: string } {
	const problems: string[] = [];
	const str = (o: Record<string, unknown>, key: string, path: string, max: number, required: boolean): string | undefined => {
		const v = o[key];
		if (v === undefined && !required) return undefined;
		if (typeof v !== "string" || (required && !v)) problems.push(`${path}${key}: expected a${required ? " non-empty" : ""} string`);
		else if (v.length > max) problems.push(`${path}${key}: longer than ${max} characters`);
		else return v;
		return undefined;
	};
	if (!isRecord(input)) return { ok: false, message: "body: expected an object" };
	const action = input.action;
	if (action === "ping") return { ok: true, data: { action } };
	if (action === "unpublish" || action === "status") {
		const remoteId = str(input, "remoteId", "", 200, true);
		return remoteId ? { ok: true, data: { action, remoteId } } : { ok: false, message: problems.join("; ") };
	}
	if (action !== "upsert") return { ok: false, message: "action: expected ping, upsert, unpublish or status" };
	const a = input.article;
	if (!isRecord(a)) return { ok: false, message: "article: expected an object" };
	const article: Article = {
		id: str(a, "id", "article.", 200, true) ?? "",
		title: str(a, "title", "article.", 500, true) ?? "",
		slug: str(a, "slug", "article.", 200, false),
		markdown: str(a, "markdown", "article.", 2_000_000, true) ?? "",
		excerpt: str(a, "excerpt", "article.", 1000, false),
		metaTitle: str(a, "metaTitle", "article.", 200, false),
		metaDescription: str(a, "metaDescription", "article.", 500, false),
		status: a.status === "publish" ? "publish" : "draft",
	};
	if (a.status !== "draft" && a.status !== "publish") problems.push("article.status: expected draft or publish");
	if (article.slug !== undefined && !SLUG.test(article.slug)) problems.push("article.slug: expected lowercase words joined by hyphens");
	const remoteId = str(input, "remoteId", "", 200, false);
	if (problems.length) return { ok: false, message: problems.join("; ") };
	return { ok: true, data: { action, article, ...(remoteId ? { remoteId } : {}) } };
}

type Failure = { ok: false; error: { code: string; message: string } };
const fail = (code: string, message: string): Failure => ({ ok: false, error: { code, message } });

/** Where a Polar Rank article lives on this site, keyed by its Polar Rank id. */
interface Link {
	contentId: string;
	collection: string;
	updatedAt: string;
}

// ── Collection mapping ──

interface Target {
	collection: string;
	label: string;
	hasSeo: boolean;
	titleField: string;
	bodyField: string;
	excerptField: string | null;
}

async function collectionSetting(ctx: PluginContext): Promise<string> {
	return (await ctx.settings.get<string>("collection")) || DEFAULT_COLLECTION;
}

/** The collection's title, rich-text body and (optional) excerpt fields, or why it cannot take articles. */
export async function resolveTarget(ctx: PluginContext, slug: string): Promise<Target | Failure> {
	const col = await ctx.schema!.getCollection(slug);
	if (!col) return fail("COLLECTION_NOT_FOUND", `This site has no "${slug}" collection. Choose another one on the Polar Rank settings page.`);
	const rich = col.fields.filter((f) => f.type === "portableText");
	const body = BODY_FIELD_PREFERENCE.map((s) => rich.find((f) => f.slug === s)).find(Boolean) ?? rich[0];
	if (!body) return fail("NO_BODY_FIELD", `The "${slug}" collection has no rich text field for the article body.`);
	const titleField = col.titleField ?? col.fields.find((f) => f.slug === "title")?.slug;
	if (!titleField) return fail("NO_TITLE_FIELD", `The "${slug}" collection has no title field.`);
	const excerpt = EXCERPT_FIELD_PREFERENCE.map((s) => col.fields.find((f) => f.slug === s && (f.type === "string" || f.type === "text"))).find(Boolean);
	return { collection: col.slug, label: col.label, hasSeo: col.hasSeo, titleField, bodyField: body.slug, excerptField: excerpt?.slug ?? null };
}

const isFailure = (v: unknown): v is Failure => typeof v === "object" && v !== null && (v as { ok?: unknown }).ok === false;

// ── Actions ──

async function existingId(ctx: PluginContext, target: Target, a: Article, remoteId: string | undefined): Promise<string | null> {
	const link = await ctx.storage.articles!.get(a.id) as Link | null;
	const candidate = remoteId ?? (link?.collection === target.collection ? link.contentId : undefined);
	if (!candidate) return null;
	return (await ctx.content!.get(target.collection, candidate)) ? candidate : null;
}

async function upsert(ctx: PluginContext, a: Article, remoteId: string | undefined) {
	const target = await resolveTarget(ctx, await collectionSetting(ctx));
	if (isFailure(target)) return target;
	const content = ctx.content!;
	const fields: Record<string, unknown> = {
		[target.titleField]: a.title,
		[target.bodyField]: markdownToPortableText(a.markdown),
		...(target.excerptField && a.excerpt !== undefined ? { [target.excerptField]: a.excerpt } : {}),
	};
	let id = await existingId(ctx, target, a, remoteId);
	if (id) {
		await content.update!(target.collection, id, { ...fields, ...(a.slug ? { slug: a.slug } : {}) });
	} else {
		const seo = target.hasSeo && (a.metaTitle || a.metaDescription) ? { seo: { title: a.metaTitle ?? null, description: a.metaDescription ?? null } } : {};
		id = (await content.create!(target.collection, { ...fields, ...seo })).id;
		// the slug is the entry's own property, set through update (create derives one from the title)
		if (a.slug) await content.update!(target.collection, id, { slug: a.slug });
	}
	await ctx.storage.articles!.put(a.id, { contentId: id, collection: target.collection, updatedAt: new Date().toISOString() } satisfies Link);
	if (a.status === "publish") {
		const current = await content.getVersioned!(target.collection, id);
		if (current) await content.publish!(target.collection, id, { _rev: current._rev });
	}
	const item = await content.get(target.collection, id);
	return {
		ok: true as const,
		id,
		collection: target.collection,
		slug: item?.slug ?? null,
		status: item?.status ?? "draft",
		url: (await content.getPublicUrl?.(target.collection, id)) ?? null,
	};
}

/** The collection a post Polar Rank made lives in (it stays there if the setting changes later). */
async function collectionOf(ctx: PluginContext, contentId: string): Promise<string> {
	const { items } = await ctx.storage.articles!.query({ where: { contentId }, limit: 1 });
	return (items[0]?.data as Link | undefined)?.collection ?? (await collectionSetting(ctx));
}

async function unpublish(ctx: PluginContext, remoteId: string) {
	const collection = await collectionOf(ctx, remoteId);
	const content = ctx.content!;
	const current = await content.getVersioned!(collection, remoteId);
	if (!current) return fail("NOT_FOUND", "That post is no longer on this site.");
	if (current.item.status === "published") await content.unpublish!(collection, remoteId, { _rev: current._rev });
	return { ok: true as const, id: remoteId, status: "draft" };
}

async function status(ctx: PluginContext, remoteId: string) {
	const collection = await collectionOf(ctx, remoteId);
	const item = await ctx.content!.get(collection, remoteId);
	if (!item) return fail("NOT_FOUND", "That post is no longer on this site.");
	return {
		ok: true as const,
		id: item.id,
		slug: item.slug,
		status: item.status,
		updatedAt: item.updatedAt,
		url: (await ctx.content!.getPublicUrl?.(collection, item.id)) ?? null,
	};
}

/** Content API errors carry a stable `code` (VALIDATION_ERROR, CONFLICT, ...); pass it on so Polar Rank can show it. */
function contentError(error: unknown): Failure {
	const e = error as { code?: unknown; message?: unknown };
	const code = typeof e?.code === "string" ? e.code : "CONTENT_ERROR";
	const message = typeof e?.message === "string" ? e.message.slice(0, 300) : "The site could not save the post.";
	return fail(code, message);
}

// ── Admin page ──

type Interaction =
	| { type: "page_load"; page: string }
	| { type: "form_submit"; action_id: string; values: Record<string, unknown> }
	| { type: "block_action"; action_id: string };

function parseInteraction(input: unknown): Interaction | null {
	if (!isRecord(input)) return null;
	if (input.type === "page_load" && typeof input.page === "string") return { type: "page_load", page: input.page };
	if (input.type === "form_submit" && typeof input.action_id === "string" && isRecord(input.values)) return { type: "form_submit", action_id: input.action_id, values: input.values };
	if (input.type === "block_action" && typeof input.action_id === "string") return { type: "block_action", action_id: input.action_id };
	return null;
}

function newSecret(): string {
	const bytes = new Uint8Array(32);
	crypto.getRandomValues(bytes);
	return `prs_${toHex(bytes.buffer)}`;
}

async function settingsPage(ctx: PluginContext, origin: string, o: { revealed?: string; notice?: string } = {}): Promise<BlockResponse> {
	const collection = await collectionSetting(ctx);
	const hasSecret = Boolean(await ctx.settings.get<string>("signingSecret"));
	const collections = (await ctx.schema!.listCollections()).filter((c) => !c.hidden && c.fields.some((f) => f.type === "portableText"));
	const target = await resolveTarget(ctx, collection);
	const endpoint = `${origin}/_emdash/api/plugins/${ctx.plugin.id}/publish`;
	return {
		blocks: [
			{ type: "header", text: "Polar Rank" },
			isFailure(target)
				? { type: "banner", variant: "error", title: "Articles can't be received yet", description: target.error.message }
				: hasSecret
					? { type: "banner", title: "Ready", description: `Articles from Polar Rank arrive in "${target.label}".` }
					: { type: "banner", variant: "alert", title: "Generate a signing secret", description: "Polar Rank needs it to send articles to this site." },
			...(o.revealed
				? [
						{ type: "banner" as const, variant: "alert" as const, title: "Copy this signing secret now", description: "It is shown once. Paste it into Polar Rank with the site address below." },
						{ type: "code" as const, code: o.revealed, language: "bash" as const },
					]
				: []),
			{
				type: "fields",
				fields: [
					{ label: "Site address for Polar Rank", value: origin },
					{ label: "Endpoint", value: endpoint },
					{ label: "Signing secret", value: hasSecret ? "Set" : "Not set" },
				],
			},
			{
				type: "actions",
				elements: [
					{
						type: "button",
						action_id: "generate_secret",
						label: hasSecret ? "Rotate signing secret" : "Generate signing secret",
						style: hasSecret ? "danger" : "primary",
						...(hasSecret
							? { confirm: { title: "Rotate the signing secret?", text: "Polar Rank stops publishing here until you paste the new secret into it.", confirm: "Rotate", deny: "Cancel" } }
							: {}),
					},
				],
			},
			{ type: "divider" },
			{
				type: "form",
				block_id: "settings",
				fields: [
					{
						type: "select",
						action_id: "collection",
						label: "Collection for articles",
						options: collections.map((c) => ({ label: c.label, value: c.slug })),
						initial_value: collection,
					},
				],
				submit: { label: "Save", action_id: "save" },
			},
			{ type: "context", text: "Polar Rank writes the title, the body (Markdown converted to rich text) and the excerpt when the collection has one. New posts stay drafts unless Polar Rank is set to publish." },
		],
		...(o.notice ? { toast: { message: o.notice, type: "success" as const } } : {}),
	};
}

// ── Plugin ──

const plugin: SandboxedPlugin = {
	routes: {
		publish: pluginRoute({
			public: true,
			methods: ["POST"],
			request: { body: "text", maxBytes: 4 * 1024 * 1024, headers: ["x-polarrank-timestamp", "x-polarrank-signature"] },
			handler: async (routeCtx, ctx) => {
				const secret = await ctx.settings.get<string>("signingSecret");
				if (!secret) return fail("NOT_CONFIGURED", "Generate a signing secret on the Polar Rank settings page of this site first.");
				const headers = routeCtx.request.headers;
				const verdict = await verify(secret, headers["x-polarrank-timestamp"], headers["x-polarrank-signature"], routeCtx.input, Math.floor(Date.now() / 1000));
				if (!verdict.ok) {
					ctx.log.warn("Refused an unsigned or stale Polar Rank request", { code: verdict.code });
					return fail(verdict.code, verdict.message);
				}
				let json: unknown;
				try {
					json = JSON.parse(routeCtx.input);
				} catch {
					return fail("INVALID_INPUT", "The body is not JSON.");
				}
				const parsed = parsePayload(json);
				if (!parsed.ok) return fail("INVALID_INPUT", parsed.message.slice(0, 300));
				const p = parsed.data;
				try {
					switch (p.action) {
						case "ping": {
							const target = await resolveTarget(ctx, await collectionSetting(ctx));
							if (isFailure(target)) return target;
							return { ok: true, collection: target.collection, label: target.label, bodyField: target.bodyField };
						}
						case "upsert":
							return await upsert(ctx, p.article, p.remoteId);
						case "unpublish":
							return await unpublish(ctx, p.remoteId);
						case "status":
							return await status(ctx, p.remoteId);
					}
				} catch (error) {
					return contentError(error);
				}
			},
		}),
		admin: {
			handler: async (routeCtx, ctx) => {
				const i = parseInteraction(routeCtx.input);
				if (!i) return { blocks: [] };
				const origin = new URL(routeCtx.request.url).origin;
				if (i.type === "page_load" && i.page === "/settings") return settingsPage(ctx, origin);
				if (i.type === "block_action" && i.action_id === "generate_secret") {
					const secret = newSecret();
					await ctx.settings.set("signingSecret", secret);
					return settingsPage(ctx, origin, { revealed: secret, notice: "New signing secret saved" });
				}
				if (i.type === "form_submit" && i.action_id === "save") {
					const chosen = typeof i.values.collection === "string" ? i.values.collection : "";
					const target = chosen ? await resolveTarget(ctx, chosen) : fail("INVALID_INPUT", "Choose a collection.");
					if (isFailure(target)) return { ...(await settingsPage(ctx, origin)), toast: { message: target.error.message, type: "error" } };
					await ctx.settings.set("collection", target.collection);
					return settingsPage(ctx, origin, { notice: "Settings saved" });
				}
				return { blocks: [] };
			},
		},
	},
};

export default plugin;
