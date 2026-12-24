/**
 * Registers commands.json with Discord, replacing the app's current commands.
 *
 *   DISCORD_APPLICATION_ID=… DISCORD_BOT_TOKEN=… npm run register
 *
 * Add DISCORD_GUILD_ID=… to try them in one server first, and `-- --clear` to remove that server's copy again. The bot token is only needed here, never by the Worker.
 */
import { readFile } from "node:fs/promises";

const { DISCORD_APPLICATION_ID: app, DISCORD_BOT_TOKEN: token, DISCORD_GUILD_ID: guild } = process.env;
if (!/^\d+$/.test(app ?? "") || !token) {
	console.error("Set DISCORD_APPLICATION_ID and DISCORD_BOT_TOKEN (Developer Portal › General Information, and › Bot).");
	process.exit(1);
}
const clear = process.argv.includes("--clear");
if (clear && !guild) {
	console.error("--clear only removes a test server's commands. Set DISCORD_GUILD_ID.");
	process.exit(1);
}
let commands = clear ? [] : JSON.parse(await readFile(new URL("../commands.json", import.meta.url), "utf8"));
// integration_types and contexts only exist on global commands
if (guild) commands = commands.map(({ integration_types, contexts, ...command }) => command);

const r = await fetch(`https://discord.com/api/v10/applications/${app}${guild ? `/guilds/${guild}` : ""}/commands`, {
	method: "PUT",
	headers: { authorization: `Bot ${token}`, "content-type": "application/json" },
	body: JSON.stringify(commands),
});
const body = await r.json().catch(() => null);
if (!r.ok) {
	console.error(`Discord refused the commands (${r.status}):`, JSON.stringify(body, null, 2));
	process.exit(1);
}
console.log(clear ? `Removed the commands of server ${guild}` : `Registered ${guild ? `in server ${guild}` : "globally"}: ${body.map((c) => `/${c.name}`).join(", ")}`);
