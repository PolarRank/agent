import { DurableObject } from "cloudflare:workers";
import { readKey } from "./connection.ts";
import { editReply, type ReplyTarget } from "./discord.ts";
import type { Env, Owner } from "./env.ts";
import { checkMessage, errorMessage, notConnected } from "./messages.ts";
import { freshCheck } from "./polarrank.ts";

export interface CheckJob { reply: ReplyTarget; owner: Owner; host: string }

/** Longer than a check can take, and as long as Discord lets us edit the reply. */
const STALE_MS = 15 * 60_000;

/**
 * One new check of one website for one connection. It runs in an alarm because a check takes minutes: a Worker stops 30
 * seconds after answering Discord, an alarm may run for 15 minutes. One object per connection and website means asking
 * twice does not spend two of the workspace's daily checks.
 */
export class CheckRun extends DurableObject<Env> {
	/** False if this website is already being checked. */
	async start(job: CheckJob): Promise<boolean> {
		const startedAt = await this.ctx.storage.get<number>("startedAt");
		if (startedAt && Date.now() - startedAt < STALE_MS) return false;
		await this.ctx.storage.put({ job, startedAt: Date.now() });
		await this.ctx.storage.setAlarm(Date.now());
		return true;
	}

	override async alarm(): Promise<void> {
		const job = await this.ctx.storage.get<CheckJob>("job");
		if (!job) return;
		try {
			// read here, not carried in the job: the key is stored in one place only
			const key = await readKey(this.env, job.owner);
			const message = key ? checkMessage(await freshCheck(key, job.host), job.owner, true) : notConnected();
			await editReply(job.reply, message);
		} catch (e) {
			await editReply(job.reply, errorMessage(e)).catch((e2: unknown) => console.error("check reply failed", String(e2)));
		} finally {
			await this.ctx.storage.deleteAll();
		}
	}
}
