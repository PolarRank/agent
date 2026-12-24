import { readKey, removeKey, saveKey } from "./connection.ts";
import { canManageGuild, deferReply, editReply, installedGuild, modal, privateReply, userId, type Interaction, type Message } from "./discord.ts";
import type { Env, Owner } from "./env.ts";
import * as say from "./messages.ts";
import { savedCheck, sites, snapshot, ToolRefused, workspaceName, type Site } from "./polarrank.ts";

/** What to answer Discord now (it waits three seconds), and the work that fills in a deferred reply. */
export interface Answer { response: Response; after?: Promise<void> }

const now = (message: Message): Answer => ({ response: privateReply(message) });

/** Defer, then replace the reply with what `work` returns (null: something else will) or with what went wrong. */
const later = (i: Interaction, share: boolean, work: () => Promise<Message | null>): Answer => ({
	response: deferReply(share),
	after: work().catch(say.errorMessage).then((m) => m ? editReply(i, m) : undefined).catch((e: unknown) => console.error("reply failed", String(e))),
});

/** A public website's hostname from a domain or URL, or null. */
export function websiteHost(input: string): string | null {
	const raw = input.trim();
	const url = URL.parse(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
	if (!url || /\s/.test(raw) || url.username || url.password || url.port) return null;
	const host = url.hostname.replace(/\.$/, "");
	return host.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(host)
		&& !/\.(?:local|localhost|internal)$/.test(host) ? host : null;
}

/** The person's own key, else the key of the server the app is installed in. */
async function connection(env: Env, i: Interaction): Promise<{ owner: Owner; key: string } | null> {
	const guild = installedGuild(i);
	const owners: Owner[] = [`user:${userId(i)}`, ...(guild ? [`guild:${guild}` as const] : [])];
	const keys = await Promise.all(owners.map((o) => readKey(env, o)));
	const at = keys.findIndex(Boolean);
	return at < 0 ? null : { owner: owners[at]!, key: keys[at]! };
}

/** Whose key to change. A server's needs the app installed there and Manage Server. */
function ownerToChange(i: Interaction, target: string): Owner | Message {
	if (target !== "guild") return `user:${userId(i)}`;
	const guild = installedGuild(i);
	if (!guild) return say.needsServer();
	return canManageGuild(i) ? `guild:${guild}` : say.needsManageServer();
}

async function check(env: Env, i: Interaction, website: string, share: boolean): Promise<Answer> {
	const host = websiteHost(website);
	if (!host) return now(say.badWebsite());
	const c = await connection(env, i);
	if (!c) return now(say.notConnected());
	return later(i, share, async () => {
		try {
			return say.checkMessage(await savedCheck(c.key, host), c.owner);
		} catch (e) {
			if (!(e instanceof ToolRefused)) throw e;
		}
		// A new check spends the workspace's daily allowance: with a server's key, not every member may do that.
		if (c.owner.startsWith("guild:") && !canManageGuild(i)) return say.noSavedCheck(host);
		// Shown before the run starts, so it can never overwrite the result.
		await editReply(i, say.checkStarted(host));
		const run = env.CHECK_RUNS.get(env.CHECK_RUNS.idFromName(`${c.owner} ${host}`));
		const started = await run.start({ reply: { application_id: i.application_id, token: i.token }, owner: c.owner, host });
		return started ? null : say.checkAlreadyRunning(host);
	});
}

function findSite(all: Site[], asked: string): Site | undefined {
	const bare = (h: string | null) => h?.replace(/^www\./, "");
	const host = bare(websiteHost(asked));
	return all.find((s) => host && bare(websiteHost(s.url)) === host) ?? all.find((s) => s.name.toLowerCase() === asked.trim().toLowerCase());
}

async function report(env: Env, i: Interaction, asked: string | undefined, share: boolean): Promise<Answer> {
	const c = await connection(env, i);
	if (!c) return now(say.notConnected());
	return later(i, share, async () => {
		const all = await sites(c.key);
		if (!all.length) return say.noSites();
		const site = asked ? findSite(all, asked) : all.length === 1 ? all[0] : undefined;
		return site ? say.reportMessage(site, await snapshot(c.key, site.id), c.owner) : say.chooseSite(all, asked);
	});
}

function connect(i: Interaction, target: string): Answer {
	const owner = ownerToChange(i, target);
	if (typeof owner !== "string") return now(owner);
	const server = target === "guild";
	return {
		response: modal({
			custom_id: `connect:${server ? "guild" : "user"}`,
			title: server ? "Connect this server" : "Connect your Polar Rank",
			components: [{
				type: 18,
				label: "Polar Rank API key",
				description: server
					? "Everyone here can read this workspace's reports. Use a Read only key."
					: "polarrank.ai › Settings › API. Choose Read only.",
				component: { type: 4, custom_id: "api_key", style: 1, min_length: 20, max_length: 200, placeholder: "rp_live_…", required: true },
			}],
		}),
	};
}

function modalValue(components: unknown, id: string): string {
	for (const c of (Array.isArray(components) ? components : []) as Array<{ component?: { custom_id?: string; value?: string } }>) {
		if (c.component?.custom_id === id) return c.component.value?.trim() ?? "";
	}
	return "";
}

/** The connect form. Permissions are checked again: they may have changed since it was opened. */
export function submitKey(env: Env, i: Interaction): Answer {
	const [form, target] = (i.data?.custom_id ?? "").split(":");
	if (form !== "connect" || !target) return now(say.help());
	const owner = ownerToChange(i, target);
	if (typeof owner !== "string") return now(owner);
	const key = modalValue(i.data?.components, "api_key");
	if (!/^rp_live_[\w-]{12,}$/.test(key)) return now(say.badKey());
	return later(i, false, async () => {
		const workspace = await workspaceName(key);
		await saveKey(env, owner, key);
		return say.connected(workspace, owner);
	});
}

export async function runCommand(env: Env, i: Interaction): Promise<Answer> {
	const sub = i.data?.options?.[0];
	const option = (name: string) => sub?.options?.find((o) => o.name === name)?.value;
	const optionText = (name: string) => option(name)?.toString() || undefined;
	const share = option("share") === true;
	switch (sub?.name) {
		case "check": return check(env, i, optionText("website") ?? "", share);
		case "report": return report(env, i, optionText("site"), share);
		case "connect": return connect(i, optionText("for") ?? "user");
		case "disconnect": {
			const owner = ownerToChange(i, optionText("for") ?? "user");
			return now(typeof owner === "string" ? say.disconnected(await removeKey(env, owner), owner) : owner);
		}
		default: return now(say.help());
	}
}
