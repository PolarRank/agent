/**
 * The publish route through EmDash's real HTTP boundary (public route, declared headers, raw text body), the content
 * runtime (create, update, publish, unpublish) and the settings page as Block Kit the host validates.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { createPluginRuntimeTestHost, type PluginRuntimeTestHost } from "@emdash-cms/plugin-test";

import { sign, verify } from "../src/plugin";

const SECRET = "prs_test_secret_value";
/** A fixed test key in the format `emdash secrets generate` prints. */
const ENCRYPTION_KEY = "emdash_enc_v1_AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";

let host: PluginRuntimeTestHost | undefined;

afterEach(async () => {
	await host?.dispose();
	host = undefined;
	vi.unstubAllEnvs();
});

async function site(o: { secret?: string | null } = {}) {
	host = await createPluginRuntimeTestHost();
	await host.fixtures.collection({
		slug: "posts",
		label: "Posts",
		fields: [
			{ slug: "title", label: "Title", type: "string" },
			{ slug: "excerpt", label: "Excerpt", type: "text" },
			{ slug: "content", label: "Content", type: "portableText" },
		],
	});
	if (o.secret !== null) await host.fixtures.plugin.setting("signingSecret", o.secret ?? SECRET);
	return host;
}

async function call(body: unknown, o: { secret?: string; timestamp?: number; signature?: string } = {}) {
	const raw = JSON.stringify(body);
	const timestamp = String(o.timestamp ?? Math.floor(Date.now() / 1000));
	const signature = o.signature ?? (await sign(o.secret ?? SECRET, timestamp, raw));
	const res = await host!.actions.routes.request("publish", {
		method: "POST",
		rawBody: raw,
		headers: { "content-type": "application/json", "x-polarrank-timestamp": timestamp, "x-polarrank-signature": signature },
	});
	const json = (await res.json()) as { success: boolean; data: Record<string, unknown> & { ok: boolean; error?: { code: string } } };
	return { status: res.status, ...json };
}

const article = (o: Record<string, unknown> = {}) => ({
	id: "art_1",
	title: "How to pick a dentist",
	slug: "pick-a-dentist",
	markdown: "## Why it matters\n\nA **good** dentist saves money.\n\n- Ask friends\n- Check reviews\n",
	excerpt: "What to check before you book.",
	metaTitle: "Pick a dentist",
	metaDescription: "What to check before you book.",
	status: "draft",
	...o,
});

describe("signature", () => {
	it("matches Polar Rank's Node implementation (the shared test vector)", async () => {
		// asserted against node:crypto in StalkC/polarrank test/emdash-provider.test.ts
		expect(await sign("prs_test_secret_value", "1800000000", '{"action":"ping"}')).toBe("sha256=605dd5e19a1bd39799b4044e863b5ba22195523d9c07b86f4320f78dc00a7c2b");
	});

	it("accepts the exact signature and refuses others, stale ones and missing headers", async () => {
		const now = 1_800_000_000;
		const good = await sign(SECRET, String(now), "{}");
		expect(good).toMatch(/^sha256=[0-9a-f]{64}$/);
		expect(await verify(SECRET, String(now), good, "{}", now)).toEqual({ ok: true });
		expect(await verify(SECRET, String(now), good, "{} ", now)).toMatchObject({ ok: false, code: "BAD_SIGNATURE" });
		expect(await verify("other", String(now), good, "{}", now)).toMatchObject({ ok: false, code: "BAD_SIGNATURE" });
		expect(await verify(SECRET, String(now), good, "{}", now + 301)).toMatchObject({ ok: false, code: "STALE_REQUEST" });
		expect(await verify(SECRET, undefined, good, "{}", now)).toMatchObject({ ok: false, code: "BAD_SIGNATURE" });
	});
});

describe("publish route", () => {
	it("answers a signed ping with the collection it writes to, without a session", async () => {
		await site();
		const r = await call({ action: "ping" });
		expect(r.status).toBe(200);
		expect(r.data).toEqual({ ok: true, collection: "posts", label: "Posts", bodyField: "content" });
	});

	it("refuses forged, stale and unconfigured requests before touching content", async () => {
		await site();
		expect((await call({ action: "upsert", article: article() }, { secret: "wrong" })).data.error?.code).toBe("BAD_SIGNATURE");
		expect((await call({ action: "upsert", article: article() }, { timestamp: Math.floor(Date.now() / 1000) - 600 })).data.error?.code).toBe("STALE_REQUEST");
		expect((await call({ action: "upsert", article: article() }, { signature: "sha256=00" })).data.error?.code).toBe("BAD_SIGNATURE");
		expect(await host!.inspect.content.list("posts")).toHaveLength(0);

		await host!.dispose();
		await site({ secret: null });
		expect((await call({ action: "ping" })).data.error?.code).toBe("NOT_CONFIGURED");
	});

	it("rejects a malformed payload with the reason", async () => {
		await site();
		const r = await call({ action: "upsert", article: { id: "x" } });
		expect(r.data.error?.code).toBe("INVALID_INPUT");
	});

	it("creates a draft post from Markdown, then updates the same post on the next delivery", async () => {
		await site();
		const first = await call({ action: "upsert", article: article() });
		// EmDash stages a draft's slug change and applies it on publish (checked in the publish test)
		expect(first.data).toMatchObject({ ok: true, collection: "posts", status: "draft" });
		const id = first.data.id as string;

		const item = await host!.inspect.content.get("posts", id);
		expect(item?.data.title).toBe("How to pick a dentist");
		expect(item?.data.excerpt).toBe("What to check before you book.");
		const blocks = item?.data.content as Array<{ _type: string; style?: string; listItem?: string }>;
		expect(blocks[0]).toMatchObject({ _type: "block", style: "h2" });
		expect(blocks.filter((b) => b.listItem === "bullet")).toHaveLength(2);

		// a retry without the remote id still finds the post by Polar Rank's article id
		// (draft edits are staged in the entry's draft revision, so publish to read them back)
		const again = await call({ action: "upsert", article: article({ title: "How to choose a dentist", status: "publish" }) });
		expect(again.data).toMatchObject({ id, status: "published", slug: "pick-a-dentist" });
		await host!.waitForDeferredTasks();
		expect(await host!.inspect.content.list("posts")).toHaveLength(1);
		expect((await host!.inspect.content.get("posts", id))?.data.title).toBe("How to choose a dentist");
	});

	it("publishes when asked, reports status, and unpublishes", async () => {
		await site();
		const r = await call({ action: "upsert", article: article({ status: "publish" }) });
		expect(r.data).toMatchObject({ ok: true, status: "published" });
		const id = r.data.id as string;
		await host!.waitForDeferredTasks();

		// an update to a live post goes live too
		const updated = await call({ action: "upsert", article: article({ status: "publish", title: "Updated title" }), remoteId: id });
		expect(updated.data).toMatchObject({ ok: true, id, status: "published" });
		await host!.waitForDeferredTasks();
		expect((await host!.inspect.content.get("posts", id))?.data.title).toBe("Updated title");

		expect((await call({ action: "status", remoteId: id })).data).toMatchObject({ ok: true, id, status: "published", slug: "pick-a-dentist" });

		expect((await call({ action: "unpublish", remoteId: id })).data).toMatchObject({ ok: true, status: "draft" });
		await host!.waitForDeferredTasks();
		expect((await host!.inspect.content.get("posts", id))?.status).not.toBe("published");
		expect((await call({ action: "status", remoteId: "missing" })).data.error?.code).toBe("NOT_FOUND");
	});

	it("says which collection cannot take articles", async () => {
		await site();
		await host!.fixtures.plugin.setting("collection", "pages");
		expect((await call({ action: "ping" })).data.error?.code).toBe("COLLECTION_NOT_FOUND");
	});
});

describe("settings page", () => {
	it("shows the endpoint, generates an encrypted signing secret once, and saves the collection", async () => {
		vi.stubEnv("EMDASH_ENCRYPTION_KEY", ENCRYPTION_KEY);
		await site({ secret: null });

		const page = await host!.admin.loadPage("/settings");
		const text = JSON.stringify(page);
		expect(text).toContain("/_emdash/api/plugins/polarrank/publish");
		expect(text).toContain("Generate signing secret");

		const generated = await host!.admin.act("/settings", "generate_secret");
		const code = generated.blocks.find((b) => b.type === "code") as { code: string } | undefined;
		expect(code?.code).toMatch(/^prs_[0-9a-f]{64}$/);
		const raw = await host!.inspect.settings.raw("signingSecret");
		expect(JSON.stringify(raw)).not.toContain(code!.code);

		// the revealed secret signs a working request; reloading the page never shows it again
		expect((await call({ action: "ping" }, { secret: code!.code })).data.ok).toBe(true);
		expect(JSON.stringify(await host!.admin.loadPage("/settings"))).not.toContain(code!.code);

		const saved = await host!.admin.submit("/settings", "save", { collection: "posts" }, { blockId: "settings" });
		expect(JSON.stringify(saved)).toContain("Settings saved");
		expect(await host!.inspect.setting("collection")).toBe("posts");
	});
});
