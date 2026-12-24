/**
 * Renders the app's real replies, filled with example data, as 1920×1080 pictures in listing/previews. They show what
 * the messages say, for review. They are drawings of Discord, not screenshots of it: see listing/listing.md.
 *
 * Needs Chrome. Set CHROME if it is not in the usual macOS place.
 */
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkMessage, help, reportMessage } from "../src/messages.ts";
import { parseCheck, parseSnapshot } from "../src/polarrank.ts";

const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const out = new URL("../listing/previews/", import.meta.url).pathname;
const icon = (await readFile(new URL("../listing/icon-512.png", import.meta.url))).toString("base64");

const questions = {
	"best invoicing software for freelancers": ["Brightbill", "Ledgerly"],
	"cheapest way to send recurring invoices": ["Ledgerly", "Paperplane Pay"],
	"invoicing app that works with Stripe": ["Brightbill"],
	"how do I chase late invoices automatically": [],
	"invoice software for small agencies": ["Ledgerly", "Brightbill", "Tallyhouse"],
};
const wins = { "how do I chase late invoices automatically": ["chatgpt", "perplexity"] };
const labels = { chatgpt: "ChatGPT", gemini: "Gemini", perplexity: "Perplexity" };

const check = checkMessage(parseCheck({
	site: "acme.example", recommended_in: "2 of 15", engines: Object.values(labels), report: "https://polarrank.ai/check/example",
	questions: Object.entries(questions).map(([question, named_instead]) => ({ question, named_instead, recommended_by: (wins[question] ?? []).map((e) => labels[e]) })),
}), "user:1");
const report = reportMessage({ id: "example", name: "Acme Invoicing", url: "https://acme.example" }, parseSnapshot({
	status: "available", recommended: 2, total: 15, checked_at: "2026-12-21T09:00:00Z", monitoring: { weekly: true },
	rows: Object.entries(questions).flatMap(([question, other_brands]) => Object.keys(labels).map((engine) => ({ question, engine, other_brands, recommended: (wins[question] ?? []).includes(engine) }))),
}), "guild:1");

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const markdown = (s) => escape(s)
	.replace(/&lt;t:(\d+):D&gt;/g, (_, t) => new Date(t * 1000).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" }))
	.replace(/\[([^\]]+)\]\((https:[^)]+)\)/g, "<a>$1</a>").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`(.+?)`/g, "<code>$1</code>").replace(/\\(.)/g, "$1");

const page = (used, { embeds: [e], components = [] }) => `<!doctype html><meta charset="utf-8"><style>
body{margin:0;width:1920px;height:1080px;background:#313338;color:#dbdee1;font:26px/1.45 "Helvetica Neue",Arial,sans-serif;display:grid;place-items:center}
main{width:1180px;display:grid;grid-template-columns:88px 1fr;column-gap:24px}img{width:88px;border-radius:50%}
.who{font-weight:600;color:#f2f3f5}.app{background:#5865f2;color:#fff;font-size:17px;border-radius:5px;padding:2px 8px;margin-left:8px}
.used{grid-column:2;color:#949ba4;font-size:22px;margin-bottom:12px}.embed{background:#2b2d31;border-left:7px solid #${e.color.toString(16).padStart(6, "0")};border-radius:7px;padding:24px 30px;margin-top:12px}
h1{font-size:29px;margin:0 0 12px;color:#f2f3f5}.d{white-space:pre-wrap}.f{color:#949ba4;font-size:20px;margin-top:18px}b{color:#f2f3f5}a{color:#00a8fc}code{background:#1e1f22;border-radius:5px;padding:2px 7px;font-size:23px}
.b{display:inline-block;background:#4e5058;color:#fff;border-radius:6px;padding:11px 26px;margin-top:14px;font-size:23px}</style>
<main><div class="used">${used} · example data</div><img src="data:image/png;base64,${icon}"><div><span class="who">Polar Rank</span><span class="app">APP</span>
<div class="embed"><h1>${markdown(e.title)}</h1><div class="d">${markdown(e.description)}</div>${e.footer ? `<div class="f">${escape(e.footer.text)}</div>` : ""}</div>
${components.flatMap((r) => r.components).map((b) => `<span class="b">${b.label} ↗</span>`).join("")}</div></main>`;

const dir = await mkdtemp(join(tmpdir(), "polarrank-previews-"));
for (const [name, used, message] of [
	["1-check", "/polarrank check website:acme.example", check],
	["2-report", "/polarrank report", report],
	["3-help", "/polarrank help", help()],
]) {
	const html = join(dir, `${name}.html`);
	await writeFile(html, page(used, message));
	execFileSync(chrome, ["--headless=new", "--hide-scrollbars", "--window-size=1920,1080", `--user-data-dir=${join(dir, "profile")}`, `--screenshot=${out}${name}.png`, `file://${html}`], { stdio: "ignore", timeout: 60_000 });
	console.log(`listing/previews/${name}.png`);
}
await rm(dir, { recursive: true, force: true });
