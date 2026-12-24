/**
 * Polar Rank for Discord: slash commands over HTTP interactions, on a Cloudflare Worker.
 *
 * `POST /interactions` takes commands and the connect form; `POST /events` takes Discord's webhook events, to delete a
 * person's key when they remove the app. Both refuse anything Discord did not sign before reading it.
 */
import { runCommand, submitKey, type Answer } from "./commands.ts";
import { removeKey } from "./connection.ts";
import { InteractionType, pong, validRequest, type Interaction } from "./discord.ts";
import type { Env } from "./env.ts";

export { CheckRun } from "./check-run.ts";
export { Connection } from "./connection.ts";

interface WebhookEvent { type: number; event?: { type: string; data?: { user?: { id: string } } } }

async function answer(env: Env, i: Interaction): Promise<Answer> {
	switch (i.type) {
		case InteractionType.Ping: return { response: pong() };
		case InteractionType.Command: return runCommand(env, i);
		case InteractionType.ModalSubmit: return submitKey(env, i);
		default: return { response: new Response("unsupported interaction", { status: 400 }) };
	}
}

async function webhookEvent(env: Env, e: WebhookEvent): Promise<Response> {
	const user = e.event?.data?.user?.id;
	if (e.event?.type === "APPLICATION_DEAUTHORIZED" && user) await removeKey(env, `user:${user}`);
	return new Response(null, { status: 204 });
}

export default {
	async fetch(request, env, ctx) {
		const { pathname } = new URL(request.url);
		if (request.method !== "POST" || (pathname !== "/interactions" && pathname !== "/events")) return new Response("not found", { status: 404 });
		const body = await request.text();
		if (!(await validRequest(env.DISCORD_PUBLIC_KEY, request.headers, body))) return new Response("invalid request signature", { status: 401 });
		if (pathname === "/events") return webhookEvent(env, JSON.parse(body) as WebhookEvent);
		const { response, after } = await answer(env, JSON.parse(body) as Interaction);
		if (after) ctx.waitUntil(after);
		return response;
	},
} satisfies ExportedHandler<Env>;
