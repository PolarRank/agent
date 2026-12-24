<!--
The public setup guide. Host it at https://polarrank.ai/docs/discord: add src/app/docs/discord/page.tsx to
StalkC/polarrank, next to src/app/docs/basecamp/page.tsx. That address returned 404 on 2026-12-24. Until it is live, link
https://github.com/PolarRank/agent/blob/master/integrations/discord/listing/setup-guide.md (works once this is merged).
-->
# Polar Rank for Discord

See whether ChatGPT, Gemini and Perplexity recommend your website, and who they name instead, without leaving Discord.

## 1. Add the app

Open Polar Rank in Discord's App Directory and choose **Add App**.

- **Add to a server** if your team should use it. You need the Manage Server permission.
- **Add to my apps** to use it yourself, in any server or DM.

The app adds slash commands only. It cannot read messages.

## 2. Create an API key

You need a Polar Rank workspace. Go to [Settings › API](https://polarrank.ai/app/settings?tab=api), change **Full access** to **Read only**, and choose **Create key**. Copy the key now, because it is shown once.

## 3. Connect it

Run `/polarrank connect` and paste the key into the form. Never paste a key into a channel.

To connect a whole server, set **for** to **Everyone in this server**. You need Manage Server. Everyone there can then read every website's reports in that workspace, so don't do this in a public server unless you want that.

## 4. Use it

| Command | What you get |
| --- | --- |
| `/polarrank report` | The latest AI visibility report for your website. With several websites, add `site` |
| `/polarrank check website:acme.com` | Which buyer questions AI answers with that website, and who it names instead |
| `/polarrank help` | A summary of the commands |

Only you see the answers. Set `share` to **True** to post one in the channel.

If a website has no saved check, `/polarrank check` runs a new one. It takes a few minutes and counts toward your workspace's daily limit. With a server's key, only people with Manage Server can start one.

## Problems

- **"Polar Rank isn't connected yet"**: do steps 2 and 3. A server's key works only in that server.
- **"Polar Rank refused this API key"**: the key was revoked or copied incompletely. Create a new one and run `/polarrank connect` again.
- **"AI visibility tracking isn't in this workspace's plan"**: see [Billing](https://polarrank.ai/app/billing).
- **A check never finished**: run the same command again after ten minutes.

## Remove your data

`/polarrank disconnect` deletes your key. Set **for** to **This server's key** to delete the server's. Also revoke the key in [Settings › API](https://polarrank.ai/app/settings?tab=api). Keys are stored encrypted and deleted after 90 days without use.

Help: support@polarrank.ai · [Privacy](https://polarrank.ai/privacy) · [Terms](https://polarrank.ai/terms)
