import { describe, expect, it } from "vitest";
import commands from "../commands.json";
import { websiteHost } from "../src/commands.ts";
import { checkMessage, plain, reportMessage } from "../src/messages.ts";
import { parseCheck, parseSnapshot, Unavailable } from "../src/polarrank.ts";
import { CHECK, SITE, SNAPSHOT } from "./helpers.ts";

describe("websiteHost", () => {
	it.each([
		["acme.com", "acme.com"], [" HTTPS://www.Acme.com/a?b#c ", "www.acme.com"], ["acme.co.uk.", "acme.co.uk"], ["münchen.de", "xn--mnchen-3ya.de"],
		["localhost", null], ["10.0.0.1", null], ["ftp://acme.com", null], ["a b.com", null], ["-acme.com", null], ["svc.internal", null],
	])("%s → %s", (input, host) => expect(websiteHost(input)).toBe(host));
});

describe("plain", () => {
	it("keeps text from AI answers from formatting, mentioning or breaking the message", () => {
		expect(plain("**[x](http://evil)**\n<@123>")).toBe("\\*\\*\\[x\\](http://evil)\\*\\* \\<@123\\>");
	});
	it("never exceeds its length or ends in half an escape", () => {
		for (const s of ["*".repeat(50), `a${"*".repeat(50)}`, "\\".repeat(50)]) {
			const out = plain(s, 20);
			expect(out.length).toBeLessThanOrEqual(20);
			expect(out).toMatch(/^a?(?:\\[*\\])+…$/);
		}
	});
});

describe("message limits", () => {
	const long = "*".repeat(500);
	const many = Array.from({ length: 50 }, (_, i) => `${i}${long}`);
	it("the largest check and report fit in an embed (4096 characters, title 256)", () => {
		const check = checkMessage(parseCheck({
			...CHECK, site: long, engines: many.slice(0, 6),
			questions: many.map((question, i) => ({ question, recommended_by: i % 2 ? many.slice(0, 6) : [], named_instead: many })),
		}), "user:1");
		const rows = many.flatMap((question) => many.slice(0, 6).map((engine) => ({ ...SNAPSHOT.rows[0], question, engine, other_brands: many })));
		const report = reportMessage({ ...SITE, name: long }, parseSnapshot({ ...SNAPSHOT, rows }), "guild:1");
		for (const { embeds } of [check, report]) {
			expect(embeds![0]!.title!.length).toBeLessThanOrEqual(256);
			expect(embeds![0]!.description!.length).toBeLessThanOrEqual(4096);
		}
	});
	it("links only to Polar Rank", () => {
		expect(checkMessage(parseCheck({ ...CHECK, report: "https://evil.example/x" }), "user:1").components).toBeUndefined();
	});
});

describe("parsing", () => {
	it("names the field that changed", () => {
		expect(() => parseCheck({ ...CHECK, recommended_in: 3 })).toThrow(new Unavailable("unexpected answer at recommended_in"));
		expect(() => parseSnapshot({ ...SNAPSHOT, checked_at: "soon" })).toThrow("checked_at");
		expect(() => parseSnapshot({ ...SNAPSHOT, status: "new" })).toThrow("status");
	});
});

describe("commands.json", () => {
	interface Command { name: string; description?: string; options?: Command[]; choices?: Array<{ name: string }> }
	const all = (c: Command): Command[] => [c, ...(c.options ?? []).flatMap(all)];
	it("stays inside Discord's limits", () => {
		for (const c of (commands as Command[]).flatMap(all)) {
			expect(c.name).toMatch(/^[a-z]{1,32}$/);
			expect(c.description!.length).toBeGreaterThan(0);
			expect(c.description!.length).toBeLessThanOrEqual(100);
			for (const choice of c.choices ?? []) expect(choice.name.length).toBeLessThanOrEqual(100);
		}
	});
});
