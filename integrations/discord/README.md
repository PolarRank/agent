# Polar Rank for Discord

Slash commands that show whether ChatGPT, Gemini and Perplexity recommend a website, and who they name instead. A Cloudflare Worker answers Discord's HTTP interactions and calls [Polar Rank's MCP server](https://polarrank.ai/docs) with the user's or the server's own API key.

**Status:** built and tested, not deployed, no Discord app created. What only the owner can do is in [NEEDS-ANTOINE.md](NEEDS-ANTOINE.md). Listing copy is in [listing/listing.md](listing/listing.md), and the public setup guide in [listing/setup-guide.md](listing/setup-guide.md).

## Commands

| Command | What it does |
| --- | --- |
| `/polarrank check website:<domain or URL> [share]` | The latest saved AI visibility check: questions won, questions lost, and who AI names instead. If none is saved, it runs a new one, which takes minutes |
| `/polarrank report [site] [share]` | The latest report for a website in the connected workspace: score, result per AI engine, questions lost. `site` can be left out if there is only one |
| `/polarrank connect [for]` | Opens a form for an API key, for you or for the whole server |
| `/polarrank disconnect [for]` | Deletes a stored key |
| `/polarrank help` | What the app does and how to connect it |

Answers are visible only to the person who asked, unless they set `share` to True. The commands work in servers, in DMs with the app, and in other DMs when a person installs the app on their account.

## How it works

```
Discord ──signed POST /interactions──▶ Worker ──▶ Connection (Durable Object): one sealed API key per user or server
                                         │
                                         ├─ saved results: after replying "thinking…"  ──▶ polarrank.ai/api/mcp/monitor
                                         └─ new check: CheckRun (Durable Object alarm) ──▶ polarrank.ai/api/mcp
```

**Why HTTP interactions and not a gateway bot.** The app only answers commands. It reads no messages and needs no presence, so a permanent WebSocket and a server to hold it would add cost and nothing else. It also needs no privileged intents and no bot token at runtime. The Slack app works the same way.

**Why Durable Objects.** Discord wants an answer within 3 seconds, and a Worker is stopped 30 seconds after it has answered. A new check takes minutes. A Durable Object alarm may run for 15 minutes, as long as Discord accepts edits to the reply. Durable Objects also store the keys with immediate consistency (you connect, and the next command works), so there is no database to create.

### Whose key is used

1. Your own key, if you connected one. Only you can use it.
2. Otherwise the server's key, but only while the app is installed in that server.

Connecting or removing a server's key needs **Manage Server**. A server's key lets every member read saved results. Only people with Manage Server can start a new check with it, because new checks count toward the workspace's daily limit.

### Security and data

- Every request must carry Discord's Ed25519 signature and a timestamp under 5 minutes old. Anything else gets `401` before it is parsed.
- Keys are typed into a private form, checked with Polar Rank, and stored with AES-256-GCM. The encryption key is a Worker secret, and the owner's Discord ID is authenticated with the ciphertext, so a sealed key does not open under another ID.
- Stored: the sealed key, under a Discord user or server ID. During a new check only: the reply token, the website and that ID. Nothing else, and no message content.
- Keys are deleted by `/polarrank disconnect`, when a person removes the app from their account (`APPLICATION_DEAUTHORIZED` at `/events`), and after 90 days without use. Discord documents no event for a *server* removing an app; the key stops working at once and the 90 days delete it.
- Text from AI answers is escaped and can't mention anyone. Buttons link only to `polarrank.ai`.

## Polar Rank endpoints

All are existing MCP tools, called with `Authorization: Bearer rp_live_…`. A **Read only** key is enough.

| Used by | Endpoint | Tool |
| --- | --- | --- |
| `connect` | `/api/mcp/monitor` | `polarrank_whoami` |
| `report` | `/api/mcp/monitor` | `polarrank_sites_list`, `get_visibility_snapshot` |
| `check` (saved) | `/api/mcp/monitor` | `check_ai_visibility`, which never starts a check here |
| `check` (new) | `/api/mcp` | `check_ai_visibility` |

### Gaps in the API

1. **No way to refresh a check.** `check_ai_visibility` returns the saved check whenever there is one, so `/polarrank check` cannot force a new one. The weekly monitoring refreshes it.
2. **The check has no date.** Its answer does not say when it ran. `/polarrank report` shows the date.
3. **A check blocks until it is done.** There is no "start, then poll". If the connection drops, the app asks the user to run the command again.
4. **Websites outside the workspace** can be checked, but the result is not saved to the workspace, so checking one again can count as another new check.
5. **`whoami` does not return the key's access level**, so the app recommends a Read only key but cannot tell whether it got one.
6. **No key-free check.** `/api/mcp/free` exists, but it allows one check per domain and limits by IP address. All Discord users would share the Worker's addresses, so the app does not use it.
7. **No OAuth sign-in.** Polar Rank's OAuth server would avoid pasting keys. It grants one website per sign-in and needs callback pages and token refresh, so it is a possible next version.

## Develop

Needs Node 22.18 or later.

```bash
cd integrations/discord
npm ci
npm run typecheck
npm test            # signed requests through the real Worker and Durable Objects, in Cloudflare's runtime
npm run bundle      # builds the Worker without deploying it
npm run previews    # redraws listing/previews from the app's real replies (needs Chrome)
```

The tests replace only Discord's and Polar Rank's servers, and any other request fails the test. CI runs the first four commands on every pull request ([discord-app.yml](../../.github/workflows/discord-app.yml)).

`commands.json` is the source of the slash commands. `npm run register` sends it to Discord.

| Setting | Where | What |
| --- | --- | --- |
| `DISCORD_PUBLIC_KEY` | Worker secret | Developer Portal › General Information › Public Key |
| `KEY_ENCRYPTION_KEY` | Worker secret | `openssl rand -hex 32`. If it changes, everyone has to connect again |
| `DISCORD_APPLICATION_ID`, `DISCORD_BOT_TOKEN` | Your shell, for `npm run register` only | Developer Portal › General Information, and › Bot |

MIT licensed. Support: support@polarrank.ai
