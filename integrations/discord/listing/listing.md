# Discord App Directory listing: Polar Rank

Where each field goes in the [Developer Portal](https://discord.com/developers/applications). Limits are from Discord's [best practices](https://docs.discord.com/developers/discovery/best-practices) and [product page guide](https://support-dev.discord.com/hc/en-us/articles/6378525413143-App-Directory-App-profile-pages), read on 2026-12-24.

## General Information

**Name:** Polar Rank

**App icon:** [`icon-512.png`](icon-512.png) (512×512, from polarrank.ai)

**Description** (max 400 characters; shown on the app's profile):

> When buyers ask ChatGPT who to use, does it name you or a competitor? Polar Rank shows you, right in Discord. Run /polarrank check on any website to see the questions it wins, the questions it loses and who AI names instead. Run /polarrank report for your latest AI visibility. Start with /polarrank help.

**Tags** (up to 5, at least 1 required): `SEO`, `Marketing`, `AI`, `Analytics`, `Productivity`

**Terms of Service URL:** https://polarrank.ai/terms

**Privacy Policy URL:** https://polarrank.ai/privacy

## Installation

**Installation contexts:** User Install and Guild Install

**Default install settings:** scope `applications.commands` for both. No bot scope and no permissions.

**Install link:** Discord Provided Link, `https://discord.com/oauth2/authorize?client_id=<APPLICATION_ID>`

## Discovery Settings

**Summary** (max 200 characters):

> See whether ChatGPT, Gemini and Perplexity recommend your website, and which competitors they name instead. AI visibility checks and reports as slash commands.

**Detailed description** (required; Markdown):

> **Your buyers ask AI who to use. Is it you?**
>
> They ask ChatGPT, Gemini and Perplexity, get a few names and pick one. If yours is missing, nothing in your analytics shows it.
>
> Polar Rank brings the answer to the Discord server where your marketing team already talks.
>
> **What you can do**
> - `/polarrank check` a website: the buyer questions it wins, the ones it loses, and who AI names instead
> - `/polarrank report`: your latest AI visibility, engine by engine
> - Set `share` to True to post a result in the channel. Otherwise only you see it
>
> **Made for teams and agencies**
> - Connect one key for the whole server, or use your own anywhere in Discord
> - Only people with Manage Server can connect the server or spend its new checks
>
> **Private by design**
> - Slash commands only: the app cannot read your messages
> - API keys go into a private form, are stored encrypted, and are deleted when you say so
>
> **To start:** create a Read only API key at polarrank.ai, then run `/polarrank connect`. You need a Polar Rank workspace.

**Category:** Discord's current documentation names no category field, only tags. If the portal shows one, choose the closest to Productivity or Utilities.

**Supported languages:** English

**Support server** (required, and it must be a Community server): `<INVITE_OR_SERVER>`, see [NEEDS-ANTOINE.md](../NEEDS-ANTOINE.md)

**External links** (up to 5):

| Name | URL |
| --- | --- |
| Website | https://polarrank.ai |
| Setup guide | https://polarrank.ai/docs/discord once published, see below |
| API and MCP docs | https://polarrank.ai/docs |
| Free AI visibility check | https://polarrank.ai/check |
| GitHub | https://github.com/PolarRank/agent |

## URL checks

`curl -s -o /dev/null -w '%{http_code}'`, 2026-12-24, no redirects:

| For | URL | Status |
| --- | --- | --- |
| Website | https://polarrank.ai | 200 |
| Terms of Service | https://polarrank.ai/terms | 200 |
| Privacy Policy | https://polarrank.ai/privacy | 200 |
| API docs | https://polarrank.ai/docs | 200 |
| MCP docs | https://polarrank.ai/mcp | 200 |
| Support | https://polarrank.ai/support | 200 |
| Free check | https://polarrank.ai/check | 200 |
| Setup guide | https://polarrank.ai/docs/discord | **404**: publish [`setup-guide.md`](setup-guide.md) there |

**The privacy policy (14 December 2026) does not mention Discord.** Discord requires a policy that describes the user data the app collects. Proposed text for its "Connections" list:

> Discord: if you use our Discord app, your Discord user or server ID and the Polar Rank API key you connect, stored encrypted. While a new check runs, we also keep the website you asked about and a temporary token for the reply. We do not read messages. You can delete the key with /polarrank disconnect. It is also deleted after 90 days without use.

## Media carousel

Up to 5 images or YouTube videos (public or unlisted). They are optional, and the first one matters most. **Discord's documentation gives no dimensions, file size or formats**, so follow what the upload form says. 1920×1080 PNG is a safe start.

Take these in Discord once the app is live, using our own workspace and no customer's data:

- [ ] 1. `/polarrank check` result: questions lost with the names AI gives instead
- [ ] 2. `/polarrank report` result with the score per engine, shared in a channel
- [ ] 3. The command list that appears after typing `/polarrank`
- [ ] 4. The `/polarrank connect` form, empty: never photograph a key
- [ ] 5. Optional: a 20–30 second screen recording on YouTube, placed first

[`previews/`](previews) shows what 1 and 2 will say. These are the app's real replies with invented example data, drawn by `npm run previews`. **They are not Discord screenshots, so don't upload them as such.**
