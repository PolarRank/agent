# Discord app: what only Antoine can do

Do these in order. Nothing here has been done: no Discord app exists and nothing is deployed. Run commands from `integrations/discord` after `npm ci`, on merged `master`.

## 1. Create the app

1. Create or pick a **Team** at https://discord.com/developers/teams. You must be its owner, because the owner's identity is verified in step 6. Turn on two-factor authentication for your account.
2. https://discord.com/developers/applications › **New Application** › name `Polar Rank`, owner: that team.
3. **General Information**: upload `listing/icon-512.png`. Paste the description, tags, Terms and Privacy URLs from [listing/listing.md](listing/listing.md). Copy the **Application ID** and **Public Key**.
4. **Installation**: tick **User Install** and **Guild Install**. Install link: **Discord Provided Link**. Default install settings: scope `applications.commands` for both, nothing else.
5. **Bot**: turn on **Public Bot**. Leave all privileged intents off. Choose **Reset Token** and keep the token for step 4. The Worker never needs it.

## 2. Set the secrets

Check that `npx wrangler whoami` shows the Cloudflare account Polar Rank should run in.

```bash
npx wrangler secret put DISCORD_PUBLIC_KEY                        # paste the Public Key; accept creating the Worker
openssl rand -hex 32 | npx wrangler secret put KEY_ENCRYPTION_KEY # if this ever changes, everyone must reconnect
```

## 3. Deploy

```bash
npm run typecheck && npm test
npm run deploy      # prints https://polarrank-discord.<your-subdomain>.workers.dev
```

Back in the Developer Portal:

1. **General Information › Interactions Endpoint URL**: `https://polarrank-discord.<your-subdomain>.workers.dev/interactions` › Save. Discord tests the signature check now, and saves only if it passes.
2. **Webhooks**: endpoint `https://polarrank-discord.<your-subdomain>.workers.dev/events`, turn Events on, select **Application Deauthorized**, save. This deletes a person's key when they remove the app.

## 4. Register the commands and try them

Try them in one server first. Your server's ID: turn on Developer Mode in Discord, then right-click the server.

```bash
read -rs DISCORD_BOT_TOKEN && export DISCORD_BOT_TOKEN     # paste the token; it stays out of your shell history
export DISCORD_APPLICATION_ID=<Application ID>
DISCORD_GUILD_ID=<server ID> npm run register              # your test server only
DISCORD_GUILD_ID=<server ID> npm run register -- --clear   # remove the test copy, or the command shows twice there
npm run register                                           # everywhere
```

Install the app with the link from **Installation**, then check, with a **Read only** key from https://polarrank.ai/app/settings?tab=api:

- [ ] `/polarrank help`
- [ ] `/polarrank report` before connecting says it isn't connected
- [ ] `/polarrank connect`, then `/polarrank report`
- [ ] `/polarrank check` on a website in your workspace
- [ ] `/polarrank check` on a website with no saved check. The result should replace the message within minutes. This uses one new check
- [ ] `/polarrank disconnect`

## 5. Publish the pages the listing points to (StalkC/polarrank)

1. **Privacy policy**: add the Discord paragraph from [listing/listing.md](listing/listing.md#url-checks). It currently doesn't mention Discord, and Discord requires the policy to describe the data the app collects.
2. **Setup guide**: publish [listing/setup-guide.md](listing/setup-guide.md) at https://polarrank.ai/docs/discord (404 today).

## 6. App Verification

Developer Portal › the app › **App Verification**. Complete the checklist, including your identity check as team owner, which Discord runs through Stripe. Then submit.

The checklist in the portal is the authority. Discord's public pages don't say whether a minimum number of servers is needed. Some older third-party guides mention about 75. If the portal asks for that, share the install link first and come back.

The **Discovery** pages appear only after verification.

## 7. Support server

1. Create a Discord server for Polar Rank support, or pick an existing one. Add a `#discord-app-help` channel.
2. Server Settings › **Enable Community** and finish the steps. The support server **must** be a Community server.
3. Put it in Developer Portal › Discovery › **Discovery Settings › Support Server**.

## 8. Screenshots and listing text

1. Take the screenshots in the [checklist](listing/listing.md#media-carousel) and upload them under **Media Carousel**.
2. Paste the summary, description, language and links from [listing/listing.md](listing/listing.md) into **Discovery Settings**. Save.
3. Read it once with **Preview App Directory**.

## 9. Enable Discovery

Discovery › **Discovery Status**: when everything is green, click **Enable Discovery**. It can take 24 hours to appear. Then search for "Polar Rank" at https://discord.com/application-directory and update the Discord row in `listings/listings-status.csv`.
