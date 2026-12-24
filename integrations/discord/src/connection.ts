import { DurableObject } from "cloudflare:workers";
import { hexBytes } from "./discord.ts";
import { UNUSED_DAYS, type Env, type Owner } from "./env.ts";

const DAY_MS = 86_400_000;

/** An API key under AES-256-GCM. */
export interface Sealed { iv: Uint8Array; data: Uint8Array }

/**
 * One stored API key: a user's own (`user:<id>`) or a server's (`guild:<id>`). It deletes itself after 90 days without
 * use, because Discord does not tell an HTTP-only app that a server has removed it.
 */
export class Connection extends DurableObject<Env> {
	async save(sealed: Sealed): Promise<void> {
		await this.ctx.storage.put({ sealed, touched: Date.now() });
		await this.ctx.storage.setAlarm(Date.now() + UNUSED_DAYS * DAY_MS);
	}

	async read(): Promise<Sealed | null> {
		const sealed = await this.ctx.storage.get<Sealed>("sealed");
		if (!sealed) return null;
		if (Date.now() - (await this.ctx.storage.get<number>("touched"))! > DAY_MS) await this.save(sealed);
		return sealed;
	}

	async remove(): Promise<boolean> {
		const had = (await this.ctx.storage.get("sealed")) !== undefined;
		await this.ctx.storage.deleteAlarm();
		await this.ctx.storage.deleteAll();
		return had;
	}

	override async alarm(): Promise<void> {
		await this.ctx.storage.deleteAll();
	}
}

function cipherKey(env: Env): Promise<CryptoKey> {
	const raw = hexBytes(env.KEY_ENCRYPTION_KEY);
	if (raw?.length !== 32) throw new Error("KEY_ENCRYPTION_KEY is not a 32-byte hex key");
	return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** The owner is authenticated with the ciphertext, so a sealed key copied to another owner does not open. */
const params = (iv: Uint8Array, owner: Owner) => ({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(owner) });

const stub = (env: Env, owner: Owner) => env.CONNECTIONS.get(env.CONNECTIONS.idFromName(owner));

export async function saveKey(env: Env, owner: Owner, apiKey: string): Promise<void> {
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const data = await crypto.subtle.encrypt(params(iv, owner), await cipherKey(env), new TextEncoder().encode(apiKey));
	await stub(env, owner).save({ iv, data: new Uint8Array(data) });
}

export async function readKey(env: Env, owner: Owner): Promise<string | null> {
	const sealed = await stub(env, owner).read();
	if (!sealed) return null;
	return new TextDecoder().decode(await crypto.subtle.decrypt(params(sealed.iv, owner), await cipherKey(env), sealed.data));
}

export const removeKey = (env: Env, owner: Owner): Promise<boolean> => stub(env, owner).remove();
