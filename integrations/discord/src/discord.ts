/** The parts of Discord's HTTP API this app uses: signed requests in, interaction responses and message edits out. */

const API = "https://discord.com/api/v10";
const MAX_SKEW_SECONDS = 300;

export const InteractionType = { Ping: 1, Command: 2, ModalSubmit: 5 } as const;
const ResponseType = { Pong: 1, Message: 4, DeferredMessage: 5, Modal: 9 } as const;
const EPHEMERAL = 1 << 6;
const ADMINISTRATOR = 1n << 3n;
const MANAGE_GUILD = 1n << 5n;

interface Option { name: string; value?: string | number | boolean; options?: Option[] }

export interface Interaction {
	type: number;
	application_id: string;
	/** Authorizes editing the reply for 15 minutes. Never logged. */
	token: string;
	guild_id?: string;
	member?: { user: { id: string }; permissions: string };
	user?: { id: string };
	/** Which installs allowed this interaction: "0" is the server that added the app, "1" the user who did. */
	authorizing_integration_owners?: Record<string, string>;
	data?: { name?: string; options?: Option[]; custom_id?: string; components?: unknown[] };
}

export interface Message {
	content?: string;
	embeds?: Array<{ title?: string; description?: string; color?: number; footer?: { text: string } }>;
	components?: unknown[];
}

export const hexBytes = (hex: string) => /^(?:[0-9a-f]{2})+$/i.test(hex) ? Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16)) : null;

/** Discord signs `<timestamp><raw body>` with the app's Ed25519 key. It sends bad signatures on purpose to check we refuse them. */
export async function validRequest(publicKey: string, headers: Headers, body: string, now = Date.now()): Promise<boolean> {
	const timestamp = headers.get("x-signature-timestamp");
	const signature = hexBytes(headers.get("x-signature-ed25519") ?? "");
	if (!timestamp || !/^\d{1,12}$/.test(timestamp) || signature?.length !== 64) return false;
	if (Math.abs(now / 1000 - Number(timestamp)) > MAX_SKEW_SECONDS) return false;
	const rawKey = hexBytes(publicKey);
	if (rawKey?.length !== 32) throw new Error("DISCORD_PUBLIC_KEY is not a 32-byte hex key");
	const key = await crypto.subtle.importKey("raw", rawKey, "Ed25519", false, ["verify"]);
	return crypto.subtle.verify("Ed25519", key, signature, new TextEncoder().encode(timestamp + body));
}

export const userId = (i: Interaction) => {
	const id = i.member?.user.id ?? i.user?.id;
	if (!id) throw new Error("Interaction has no user");
	return id;
};

/** The server this interaction came from, only if the app is installed there (not merely carried in by a user install). */
export const installedGuild = (i: Interaction) =>
	i.guild_id && i.authorizing_integration_owners?.["0"] === i.guild_id ? i.guild_id : null;

export const canManageGuild = (i: Interaction) =>
	(BigInt(i.member?.permissions ?? "0") & (ADMINISTRATOR | MANAGE_GUILD)) !== 0n;

/** Names in a message can come from AI answers and websites, so nothing in one may ping anybody. */
const safe = (message: Message) => ({ ...message, allowed_mentions: { parse: [] } });

export const pong = () => Response.json({ type: ResponseType.Pong });
/** A reply only the person who ran the command sees. */
export const privateReply = (message: Message) =>
	Response.json({ type: ResponseType.Message, data: { ...safe(message), flags: EPHEMERAL } });
/** "Thinking…": the answer follows through editReply. Whether others see it is fixed here. */
export const deferReply = (share = false) =>
	Response.json({ type: ResponseType.DeferredMessage, data: share ? {} : { flags: EPHEMERAL } });
export const modal = (data: { custom_id: string; title: string; components: unknown[] }) =>
	Response.json({ type: ResponseType.Modal, data });

export type ReplyTarget = Pick<Interaction, "application_id" | "token">;

/** 404: our edit overtook the deferred reply it edits. 429 and 5xx: Discord is busy, and a finished check would be lost. */
const worthRetrying = (status: number) => status === 404 || status === 429 || status >= 500;

/** Replace the deferred reply. */
export async function editReply({ application_id, token }: ReplyTarget, message: Message): Promise<void> {
	for (let attempt = 1; ; attempt++) {
		const r = await fetch(`${API}/webhooks/${application_id}/${token}/messages/@original`, {
			method: "PATCH",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(safe({ content: "", embeds: [], components: [], ...message })),
			signal: AbortSignal.timeout(5_000),
		});
		if (r.ok) return;
		if (attempt === 3 || !worthRetrying(r.status)) throw new Error(`Discord refused the reply (${r.status})`);
		const wait = Number(r.headers.get("retry-after"));
		await scheduler.wait(Math.min(wait > 0 ? wait * 1000 : 500, 3_000));
	}
}
