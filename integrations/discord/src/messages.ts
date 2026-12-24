import type { Message } from "./discord.ts";
import { UNUSED_DAYS, type Owner } from "./env.ts";
import { KeyRejected, POLARRANK, RateLimited, ToolRefused, Unavailable, type Check, type Site, type Snapshot } from "./polarrank.ts";

const COLOR = 0x2563eb;
const SETTINGS = `${POLARRANK}/app/settings?tab=api`;
const MAX_LOST = 5;
const MAX_WON = 3;
const MAX_BRANDS = 4;
const MAX_SITES = 20;

const ENGINE_LABEL: Record<string, string> = {
	chatgpt: "ChatGPT", gemini: "Gemini", perplexity: "Perplexity", grok: "Grok", claude: "Claude", meta: "Meta AI",
};

/** Text from websites and AI answers: one line, a sane length, and no Discord formatting of its own. */
export function plain(text: string, max = 200): string {
	const line = text.replace(/\s+/g, " ").trim();
	const escaped = line.replace(/[\\*_~`|<>[\]#]/g, "\\$&");
	// measured after escaping, so a full message always fits Discord's limits; a cut must not leave half an escape
	return escaped.length > max ? `${escaped.slice(0, max - 1).replace(/(?<!\\)(?:\\\\)*\\$/, (tail) => tail.slice(1)).trimEnd()}…` : escaped;
}

const text = (content: string): Message => ({ content });
const linkButton = (label: string, url: string) => [{ type: 1, components: [{ type: 2, style: 5, label, url }] }];
const brands = (names: string[]) => names.slice(0, MAX_BRANDS).map((b) => plain(b, 60)).join(", ");
const keyUsed = (owner: Owner) => (owner.startsWith("guild:") ? "This server's Polar Rank workspace" : "Your Polar Rank workspace");

function lost(items: Array<{ question: string; instead: string[] }>): string {
	if (!items.length) return "";
	const lines = items.slice(0, MAX_LOST).map(({ question, instead }) =>
		`• ${plain(question)}${instead.length ? `\n  AI names ${brands(instead)}` : ""}`);
	const more = items.length - MAX_LOST;
	return `\n\n**Questions lost**\n${lines.join("\n")}${more > 0 ? `\n…and ${more} more` : ""}`;
}

export function checkMessage(c: Check, owner: Owner, isNew = false): Message {
	const won = c.questions.filter((q) => q.recommendedBy.length);
	const wonLines = won.slice(0, MAX_WON).map((q) => `• ${plain(q.question)}\n  Recommended by ${q.recommendedBy.map((e) => plain(e, 30)).join(", ")}`);
	return {
		embeds: [{
			title: `AI visibility: ${plain(c.site, 200)}`,
			color: COLOR,
			description: `AI recommends this website in **${plain(c.recommendedIn, 30)}** answers.\nAsked: ${c.engines.map((e) => plain(e, 30)).join(", ")}`
				+ lost(c.questions.filter((q) => !q.recommendedBy.length).map((q) => ({ question: q.question, instead: q.namedInstead })))
				+ (won.length ? `\n\n**Questions won**\n${wonLines.join("\n")}` : ""),
			footer: { text: `${isNew ? "New check" : "Latest saved check"} · ${keyUsed(owner)}` },
		}],
		...(c.reportUrl.startsWith(`${POLARRANK}/`) ? { components: linkButton("Full report", c.reportUrl) } : {}),
	};
}

const UNAVAILABLE: Record<string, string> = {
	tracking_not_in_plan: "AI visibility tracking isn't in this workspace's plan.",
	no_completed_check: "No AI visibility check has finished for this website yet.",
	no_answers: "The latest check has no answers from the AI engines in this plan.",
};

export function reportMessage(site: Site, s: Snapshot, owner: Owner): Message {
	const open = linkButton("Open in Polar Rank", `${POLARRANK}/app/s/${encodeURIComponent(site.id)}/visibility`);
	if (s.status === "unavailable") {
		return { content: `**${plain(site.name || site.url)}**: ${UNAVAILABLE[s.reason] ?? "No AI visibility report is available."}`, components: open };
	}
	const engines = new Map<string, { won: number; answered: number }>();
	const questions = new Map<string, { won: boolean; others: Map<string, number> }>();
	for (const row of s.rows) {
		if (row.recommended === null) continue;
		const e = engines.get(row.engine) ?? { won: 0, answered: 0 };
		engines.set(row.engine, { won: e.won + Number(row.recommended), answered: e.answered + 1 });
		const q = questions.get(row.question) ?? { won: false, others: new Map() };
		q.won ||= row.recommended;
		for (const b of row.otherBrands) q.others.set(b, (q.others.get(b) ?? 0) + 1);
		questions.set(row.question, q);
	}
	const gaps = [...questions].filter(([, q]) => !q.won)
		.map(([question, q]) => ({ question, instead: [...q.others].sort((a, b) => b[1] - a[1]).map(([name]) => name) }));
	return {
		embeds: [{
			title: `AI visibility report: ${plain(site.name || site.url, 200)}`,
			color: COLOR,
			description: `AI recommends this website in **${s.recommended} of ${s.total}** answers.\n`
				+ `Checked <t:${Math.floor(s.checkedAt.getTime() / 1000)}:D>${s.weekly ? ", updated weekly" : ""}\n\n`
				+ [...engines].map(([id, e]) => `${plain(ENGINE_LABEL[id] ?? id, 30)}: **${e.won} of ${e.answered}**`).join("\n")
				+ lost(gaps),
			footer: { text: keyUsed(owner) },
		}],
		components: open,
	};
}

export const chooseSite = (sites: Site[], asked?: string): Message => {
	const names = sites.slice(0, MAX_SITES).map((s) => `• ${plain(s.url.replace(/^https?:\/\//, "").replace(/\/$/, ""), 60)}`);
	const more = sites.length - MAX_SITES;
	return text(`${asked ? `No website called **${plain(asked, 100)}** in this workspace.` : "This workspace has several websites."} Run \`/polarrank report\` with one of these as \`site\`:\n${names.join("\n")}${more > 0 ? `\n…and ${more} more` : ""}`);
};

export const noSites = () => text(`This Polar Rank workspace has no websites yet. Add one: ${POLARRANK}/app`);

export const notConnected = () => text(
	`Polar Rank isn't connected yet.\n1. Create a **Read only** API key: <${SETTINGS}>\n2. Run \`/polarrank connect\` and paste it.\nTo connect a whole server, someone with Manage Server picks "Everyone in this server".`);

export const connected = (workspace: string, owner: Owner): Message => text(
	`Connected to **${plain(workspace, 100)}**. ${owner.startsWith("guild:")
		? "Everyone in this server can now read its saved reports. Only people with Manage Server can start new checks with this key."
		: "Only you can use this key, in any server or DM."}\nTry \`/polarrank report\`. To delete the key, run \`/polarrank disconnect\`.`);

export const disconnected = (had: boolean, owner: Owner): Message => {
	const whose = owner.startsWith("guild:") ? "This server" : "You";
	return text(had
		? `Key deleted from Polar Rank for Discord. To stop it working anywhere, revoke it too: <${SETTINGS}>`
		: `${whose} had no Polar Rank key connected.`);
};

export const checkStarted = (host: string) => text(
	`No saved check for **${plain(host, 253)}**, so Polar Rank is asking the AI engines now. The result replaces this message in a few minutes. If it hasn't after 10, run the command again.`);
export const checkAlreadyRunning = (host: string) => text(`A check of **${plain(host, 253)}** is already running. Run the command again in a few minutes to see the result.`);
export const noSavedCheck = (host: string) => text(
	`This server's workspace has no saved check for **${plain(host, 253)}**. Someone with Manage Server can start one, or connect your own key with \`/polarrank connect\`.`);

export const badWebsite = () => text("Enter a public website, for example `acme.com` or `https://acme.com`.");
export const badKey = () => text(`That doesn't look like a Polar Rank API key. Keys start with \`rp_live_\`. Create one here: <${SETTINGS}>`);
export const needsManageServer = () => text("You need the **Manage Server** permission to change this server's Polar Rank key. You can connect your own key instead: `/polarrank connect`.");
export const needsServer = () => text("Add Polar Rank to a server and run this there to connect that server. Here you can connect your own key: `/polarrank connect`.");

export const help = (): Message => ({
	embeds: [{
		title: "Polar Rank for Discord",
		color: COLOR,
		description: [
			"See whether ChatGPT, Gemini and Perplexity recommend a website, and who they name instead.",
			"",
			"`/polarrank check` a website's AI visibility: questions won, questions lost, and to whom",
			"`/polarrank report` the latest report for a website in your workspace",
			"`/polarrank connect` add your Polar Rank API key, for you or for the server",
			"`/polarrank disconnect` delete a stored key",
			"",
			"Only you see the answers, unless you set `share` to True. Your own key is used before the server's.",
			`A new check takes a few minutes and counts toward your workspace's daily limit. Keys are stored encrypted and deleted after ${UNUSED_DAYS} days without use.`,
			"",
			`[Create an API key](${SETTINGS}) · [Docs](${POLARRANK}/docs) · [Privacy](${POLARRANK}/privacy) · [Terms](${POLARRANK}/terms) · support@polarrank.ai`,
		].join("\n"),
	}],
});

export function errorMessage(e: unknown): Message {
	if (e instanceof KeyRejected) return text(`Polar Rank refused this API key: it is invalid or was revoked. Create a new one (<${SETTINGS}>) and run \`/polarrank connect\`.`);
	if (e instanceof RateLimited) return text("Too many requests with this API key. Try again in a minute.");
	if (e instanceof ToolRefused) return text(`Polar Rank says: ${plain(e.message, 300)}`);
	console.error(e instanceof Unavailable ? "polarrank unavailable" : "unexpected error", String(e));
	return text(e instanceof Unavailable
		? "Polar Rank didn't answer in time. Try again in a few minutes."
		: "Something went wrong on our side. Try again, or write to support@polarrank.ai.");
}
