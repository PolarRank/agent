/** The whole flow, inside workerd: signed requests in through the Worker, real Durable Objects, only Discord and Polar Rank faked. */
import { env, runDurableObjectAlarm, runInDurableObject, SELF } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../src/env.ts";
import { CHECK, command, connect, KEY, MANAGE_GUILD, newId, Refusal, signed, SITE, submit, upstream, type Upstream } from "./helpers.ts";

const EPHEMERAL = 64;
const NONE_SAVED = new Refusal("No completed AI visibility check is saved for this website.");
const bindings = env as unknown as Env;

let up: Upstream;
beforeEach(() => { up = upstream(); });
afterEach(() => { vi.restoreAllMocks(); });

describe("Discord's signature", () => {
	it("answers a signed PING with PONG", async () => {
		const r = await signed("/interactions", { type: 1, application_id: "1", token: "t" });
		expect(r.status).toBe(200);
		expect(r.headers.get("content-type")).toContain("application/json");
		expect(await r.json()).toEqual({ type: 1 });
	});

	it.each(["/interactions", "/events"])("refuses changed, stale, unsigned and garbled requests to %s", async (path) => {
		const ping = { type: 1 };
		expect((await signed(path, ping, { tamper: (b) => b.replace("1", "2") })).status).toBe(401);
		expect((await signed(path, ping, { timestamp: Math.floor(Date.now() / 1000) - 600 })).status).toBe(401);
		const send = (headers: Record<string, string>) => SELF.fetch(`https://discord.test${path}`, { method: "POST", body: "{}", headers });
		expect((await send({})).status).toBe(401);
		const timestamp = String(Math.floor(Date.now() / 1000));
		expect((await send({ "x-signature-timestamp": timestamp, "x-signature-ed25519": "zz" })).status).toBe(401);
		expect((await send({ "x-signature-timestamp": timestamp, "x-signature-ed25519": "ab".repeat(64) })).status).toBe(401);
	});

	it("has nothing at other addresses or methods", async () => {
		expect((await SELF.fetch("https://discord.test/interactions")).status).toBe(404);
		expect((await SELF.fetch("https://discord.test/", { method: "POST" })).status).toBe(404);
	});

	it("refuses interaction types it does not know", async () => {
		expect((await signed("/interactions", { type: 99 })).status).toBe(400);
	});
});

describe("/polarrank help", () => {
	it("explains the app to the person who asked, connected or not", async () => {
		const { reply } = await command({ user: newId() }, "help");
		expect(reply).toMatchObject({ type: 4, data: { flags: EPHEMERAL } });
		const text = reply.data.embeds![0]!.description;
		for (const name of ["check", "report", "connect", "disconnect"]) expect(text).toContain(`/polarrank ${name}`);
	});
});

describe("without a key", () => {
	it.each([["check", { website: "acme.com" }], ["report", {}]] as const)("/polarrank %s says how to connect, privately, and calls nobody", async (name, options) => {
		const { reply } = await command({ user: newId(), guild: newId() }, name, { ...options, share: true });
		expect(reply).toMatchObject({ type: 4, data: { flags: EPHEMERAL } });
		expect(reply.data.content).toContain("Polar Rank isn't connected yet");
		expect(reply.data.content).toContain("/polarrank connect");
		expect(up.calls).toEqual([]);
	});
});

describe("/polarrank connect", () => {
	it("asks for the key in a form, so it never appears in a channel", async () => {
		const { reply } = await command({ user: newId() }, "connect");
		expect(reply).toMatchObject({ type: 9, data: { custom_id: "connect:user", components: [{ type: 18, component: { type: 4, custom_id: "api_key" } }] } });
	});

	it("checks the key with Polar Rank, then stores it encrypted", async () => {
		const user = newId();
		const { reply, token } = await submit({ user }, "user", ` ${KEY} `);
		expect(reply).toEqual({ type: 5, data: { flags: EPHEMERAL } });
		expect((await up.shown(token)).text).toContain("Connected to **Acme Inc**");
		expect(up.calls).toEqual([{ endpoint: "saved", tool: "polarrank_whoami", args: {}, key: KEY }]);

		const id = bindings.CONNECTIONS.idFromName(`user:${user}`);
		const stored = await runInDurableObject(bindings.CONNECTIONS.get(id), (_, s) => s.storage.get<{ data: Uint8Array }>("sealed"));
		expect(new TextDecoder().decode(stored!.data)).not.toContain("rp_live_");
	});

	it("stores nothing when Polar Rank refuses the key", async () => {
		const user = newId();
		up.state.tools["saved polarrank_whoami"] = () => Response.json({ jsonrpc: "2.0", error: { code: -32001, message: "This API key is invalid or revoked." }, id: null }, { status: 401 });
		expect(await connect(up, { user })).toContain("refused this API key");
		expect((await command({ user }, "report")).reply.data.content).toContain("isn't connected yet");
	});

	it("refuses text that is not a key without sending it anywhere", async () => {
		const { reply } = await submit({ user: newId() }, "user", "my-password-by-mistake");
		expect(reply.data.content).toContain("doesn't look like a Polar Rank API key");
		expect(up.calls).toEqual([]);
	});

	it("lets only Manage Server connect a server, at the form and again at its submission", async () => {
		const member = { user: newId(), guild: newId() };
		expect((await command(member, "connect", { for: "guild" })).reply.data.content).toContain("Manage Server");
		expect((await submit(member, "guild", KEY)).reply.data.content).toContain("Manage Server");
		expect((await command({ ...member, permissions: MANAGE_GUILD }, "connect", { for: "guild" })).reply).toMatchObject({ type: 9, data: { custom_id: "connect:guild" } });
		expect((await command({ ...member, permissions: "8" }, "connect", { for: "guild" })).reply.type).toBe(9);
		expect(up.calls).toEqual([]);
	});

	it("needs the app installed in the server, not carried in by a user install", async () => {
		const { reply } = await command({ user: newId(), guild: newId(), permissions: MANAGE_GUILD, installed: false }, "connect", { for: "guild" });
		expect(reply.data.content).toContain("Add Polar Rank to a server");
	});
});

describe("whose key is used", () => {
	it("a server's key serves its members, in that server only, and only while the app is installed there", async () => {
		const guild = newId();
		await connect(up, { user: newId(), guild, permissions: MANAGE_GUILD }, "guild");
		const member = { user: newId(), guild };
		expect((await up.shown((await command(member, "report")).token)).text).toContain("Acme");
		expect((await command({ ...member, guild: newId() }, "report")).reply.data.content).toContain("isn't connected yet");
		expect((await command({ user: member.user }, "report")).reply.data.content).toContain("isn't connected yet");
		expect((await command({ ...member, installed: false }, "report")).reply.data.content).toContain("isn't connected yet");
	});

	it("a person's own key comes before the server's, and no one else can use it", async () => {
		const guild = newId();
		const user = newId();
		await connect(up, { user: newId(), guild, permissions: MANAGE_GUILD }, "guild");
		await connect(up, { user }, "user", `${KEY}own`);
		await up.shown((await command({ user, guild }, "report")).token);
		expect(up.calls.at(-1)!.key).toBe(`${KEY}own`);
		await up.shown((await command({ user: newId(), guild }, "report")).token);
		expect(up.calls.at(-1)!.key).toBe(KEY);
	});
});

describe("/polarrank report", () => {
	it("shows the only website's latest report", async () => {
		const user = newId();
		await connect(up, { user });
		const { reply, token } = await command({ user }, "report");
		expect(reply).toEqual({ type: 5, data: { flags: EPHEMERAL } });
		const { text, message } = await up.shown(token);
		expect(text).toContain("AI visibility report: Acme");
		expect(text).toContain("**1 of 3** answers");
		expect(text).toContain("ChatGPT: **0 of 1**\nGemini: **1 of 2**");
		expect(text).toContain("• best invoicing software\n  AI names FreshBooks, Wave");
		expect(text).not.toContain("• invoicing for freelancers");
		expect(message.allowed_mentions).toEqual({ parse: [] });
		expect(JSON.stringify(message.components)).toContain(`https://polarrank.ai/app/s/${SITE.id}/visibility`);
		expect(up.calls.every((c) => c.endpoint === "saved")).toBe(true);
	});

	it("posts to the channel only when asked to", async () => {
		const user = newId();
		await connect(up, { user });
		expect((await command({ user }, "report", { share: true })).reply).toEqual({ type: 5, data: {} });
	});

	it("finds a website by domain, URL or name, and lists them when it cannot tell", async () => {
		const user = newId();
		const other = { id: "11111111-1111-4111-8111-111111111111", name: "Other Shop", url: "https://www.other.shop" };
		up.state.tools["saved polarrank_sites_list"] = () => ({ sites: [SITE, other] });
		await connect(up, { user });
		for (const site of ["other.shop", "https://other.shop/pricing", "other shop"]) {
			await up.shown((await command({ user }, "report", { site })).token);
			expect(up.calls.at(-1)).toMatchObject({ tool: "get_visibility_snapshot", args: { site_id: other.id } });
		}
		expect((await up.shown((await command({ user }, "report")).token)).text).toMatch(/several websites[^]*acme\.com[^]*www\.other\.shop/);
		expect((await up.shown((await command({ user }, "report", { site: "nope.com" })).token)).text).toContain("No website called **nope.com**");
	});

	it("says why there is no report", async () => {
		const user = newId();
		await connect(up, { user });
		up.state.tools["saved get_visibility_snapshot"] = () => ({ site_id: SITE.id, status: "unavailable", reason: "tracking_not_in_plan", monitoring: {} });
		expect((await up.shown((await command({ user }, "report")).token)).text).toContain("isn't in this workspace's plan");
		up.state.tools["saved polarrank_sites_list"] = () => ({ sites: [] });
		expect((await up.shown((await command({ user }, "report")).token)).text).toContain("no websites yet");
	});
});

describe("/polarrank check", () => {
	it("refuses anything that is not a public website, before using the key", async () => {
		const user = newId();
		await connect(up, { user });
		up.calls.length = 0;
		for (const website of ["", "acme", "http://127.0.0.1", "https://user:pw@acme.com", "acme.com:8080", "printer.local"]) {
			expect((await command({ user }, "check", { website })).reply.data.content).toContain("Enter a public website");
		}
		expect(up.calls).toEqual([]);
	});

	it("shows the saved check without starting a new one", async () => {
		const user = newId();
		await connect(up, { user });
		const { text, message } = await up.shown((await command({ user }, "check", { website: "https://acme.com/pricing" })).token);
		expect(text).toContain("**1 of 6** answers");
		expect(text).toContain("• best invoicing software\n  AI names FreshBooks, Wave");
		expect(text).toContain("• invoicing for freelancers\n  Recommended by Gemini");
		expect(JSON.stringify(message.components)).toContain(CHECK.report);
		expect(up.calls.slice(1)).toEqual([{ endpoint: "saved", tool: "check_ai_visibility", args: { url: "acme.com" }, key: KEY }]);
	});

	it("runs a new check when none is saved: says so, then replaces that with the result", async () => {
		const user = newId();
		await connect(up, { user });
		up.state.tools["saved check_ai_visibility"] = () => NONE_SAVED;
		const gate = Promise.withResolvers<unknown>();
		up.state.tools["live check_ai_visibility"] = () => gate.promise;
		const { token } = await command({ user }, "check", { website: "acme.com" });
		expect((await up.shown(token)).text).toContain("asking the AI engines now");

		// asking again while it runs must not spend a second check
		await vi.waitFor(() => expect(up.calls.at(-1)!.endpoint).toBe("live"));
		const again = await command({ user }, "check", { website: "acme.com" });
		expect((await up.shown(again.token, 2)).text).toContain("already running");

		gate.resolve(CHECK);
		expect((await up.shown(token, 2)).text).toContain("**1 of 6** answers");
		expect(up.calls.filter((c) => c.endpoint === "live")).toHaveLength(1);
	});

	it("lets the server's key start new checks for Manage Server only", async () => {
		const guild = newId();
		const admin = { user: newId(), guild, permissions: MANAGE_GUILD };
		await connect(up, admin, "guild");
		up.state.tools["saved check_ai_visibility"] = () => NONE_SAVED;
		up.state.tools["live check_ai_visibility"] = () => CHECK;
		const member = await command({ user: newId(), guild }, "check", { website: "acme.com" });
		expect((await up.shown(member.token)).text).toContain("Someone with Manage Server can start one");
		expect(up.calls.some((c) => c.endpoint === "live")).toBe(false);
		expect((await up.shown((await command(admin, "check", { website: "acme.com" })).token, 2)).text).toContain("**1 of 6** answers");
	});

	it("passes on Polar Rank's reason when the new check is refused, and can be asked again", async () => {
		const user = newId();
		await connect(up, { user });
		up.state.tools["saved check_ai_visibility"] = () => NONE_SAVED;
		up.state.tools["live check_ai_visibility"] = () => new Refusal("That's 3 new checks today. Try again tomorrow.");
		expect((await up.shown((await command({ user }, "check", { website: "acme.com" })).token, 2)).text).toContain("3 new checks today");
		up.state.tools["live check_ai_visibility"] = () => CHECK;
		await vi.waitFor(async () => {
			expect((await up.shown((await command({ user }, "check", { website: "acme.com" })).token, 2)).text).toContain("**1 of 6** answers");
		});
	});
});

describe("when something fails", () => {
	const answers: Array<[string, () => unknown, string]> = [
		["a revoked key", () => Response.json({}, { status: 401 }), "invalid or was revoked"],
		["the rate limit", () => Response.json({}, { status: 429 }), "Too many requests"],
		["a server error", () => new Response("<html>", { status: 502 }), "didn't answer in time"],
		["a network failure", () => { throw new TypeError("network"); }, "didn't answer in time"],
		["an answer in a new shape", () => ({ sites: [{ id: 1 }] }), "didn't answer in time"],
	];
	it.each(answers)("explains %s", async (_, answer, text) => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const user = newId();
		await connect(up, { user });
		up.state.tools["saved polarrank_sites_list"] = answer;
		expect((await up.shown((await command({ user }, "report")).token)).text).toContain(text);
	});

	it("tries again when Discord does not take the reply yet", async () => {
		const user = newId();
		await connect(up, { user });
		up.state.editStatuses = [404, 503];
		expect((await up.shown((await command({ user }, "report")).token)).text).toContain("Acme");
	});

	it("never writes the key or the reply token to the log", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const user = newId();
		await connect(up, { user });
		up.state.editStatuses = [403];
		const { token } = await command({ user }, "report");
		await vi.waitFor(() => expect(log).toHaveBeenCalled());
		const logged = JSON.stringify(log.mock.calls);
		expect(logged).toContain("403");
		expect(logged).not.toContain(KEY);
		expect(logged).not.toContain(token);
	});
});

describe("deleting keys", () => {
	it("/polarrank disconnect deletes your key", async () => {
		const user = newId();
		await connect(up, { user });
		expect((await command({ user }, "disconnect")).reply.data.content).toContain("Key deleted");
		expect((await command({ user }, "report")).reply.data.content).toContain("isn't connected yet");
		expect((await command({ user }, "disconnect")).reply.data.content).toContain("had no Polar Rank key");
	});

	it("only Manage Server can delete a server's key", async () => {
		const guild = newId();
		const admin = { user: newId(), guild, permissions: MANAGE_GUILD };
		await connect(up, admin, "guild");
		expect((await command({ user: newId(), guild }, "disconnect", { for: "guild" })).reply.data.content).toContain("Manage Server");
		expect((await command(admin, "disconnect", { for: "guild" })).reply.data.content).toContain("Key deleted");
	});

	it("removing the app from your account deletes your key", async () => {
		const user = newId();
		await connect(up, { user });
		expect((await signed("/events", { version: 1, type: 0 })).status).toBe(204);
		const event = { type: "APPLICATION_DEAUTHORIZED", timestamp: "2026-12-24T00:00:00", data: { user: { id: user } } };
		expect((await signed("/events", { version: 1, type: 1, event })).status).toBe(204);
		expect((await command({ user }, "report")).reply.data.content).toContain("isn't connected yet");
	});

	it("a key nobody uses is deleted", async () => {
		const user = newId();
		await connect(up, { user });
		const stub = bindings.CONNECTIONS.get(bindings.CONNECTIONS.idFromName(`user:${user}`));
		const due = await runInDurableObject(stub, (_, s) => s.storage.getAlarm());
		expect(Math.round((due! - Date.now()) / 86_400_000)).toBe(90);
		expect(await runDurableObjectAlarm(stub)).toBe(true);
		expect((await command({ user }, "report")).reply.data.content).toContain("isn't connected yet");
	});
});
