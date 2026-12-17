# Polar Rank for Zapier

A [Zapier Platform CLI](https://docs.zapier.com/platform/build-cli/overview) integration for [Polar Rank](https://polarrank.ai). Polar Rank's agents write, fact-check and publish the articles that get a business named in Google and ChatGPT. This integration lets a Zap start articles, feed keywords and knowledge, approve and publish, and fire when an article goes live.

## What's inside

| Kind | Key | What it does |
| --- | --- | --- |
| Auth | custom API key | `Authorization: Bearer rp_live_...`, tested with `GET /whoami`; the connection is labelled with the workspace name |
| Trigger | `new_published_article` | New Published Article: polls `GET /sites/{site_id}/articles?status=published`, deduped on `id` |
| Trigger (hidden) | `site` | Site dropdown (`GET /sites`) |
| Trigger (hidden) | `article` | Article dropdown: recent articles across all sites |
| Create | `generate_article` | Polar Rank writes and fact-checks an article for a keyword (one article of quota) |
| Create | `add_keywords` | Adds keywords to a site's plan |
| Create | `add_knowledge` | Saves a URL (page, PDF, YouTube, podcast) or pasted text as knowledge |
| Create | `approve_article` | Approves an article so it publishes on its scheduled day |
| Create | `publish_article` | Publishes an article now to every connected integration |
| Search | `find_article` | Finds an article by ID (`GET /articles/{id}`), optionally with its Markdown and HTML |

API errors (`{ ok: false, error }`) show the API's own message in Zapier, e.g. `This API key is invalid or revoked.`

## Develop and test

```bash
cd integrations/zapier
npm install
npm test                                  # jest + nock, no network or key needed
npx zapier-platform validate              # schema + Zapier integration checks, works without login
```

## Publish (maintainers)

The icon for the publishing form is [`icon.png`](icon.png) (256x256).

1. Install the CLI and log in with the Polar Rank Zapier account:
   ```bash
   npm install -g zapier-platform-cli
   zapier login
   ```
2. Register the integration (once). It asks for title, description, homepage, audience, role and category; use: title `Polar Rank`, homepage `https://polarrank.ai`, category `Marketing` (or `Content & Files`), audience Public, role Employee/Founder. This writes `.zapierapprc` (gitignored; keep it locally or commit it if you want CI pushes).
   ```bash
   cd integrations/zapier
   zapier register "Polar Rank"
   ```
3. Push the version (`package.json` `version`, currently 1.0.0):
   ```bash
   npm install && npm test && zapier push
   ```
4. Test it in the Zap editor with a real key: create a Zap with Polar Rank's New Published Article trigger and a Generate Article action. Check the connection label shows your workspace name.
5. Make it the live version:
   ```bash
   zapier promote 1.0.0
   ```
6. Submit for public review: open [developer.zapier.com](https://developer.zapier.com) > Polar Rank > **Publishing** (Visibility). Fill in the app profile (logo `icon.png`, description, homepage, category, support email `antoine@polarrank.ai`), give reviewers a test Polar Rank account and API key with at least one site, and submit. Zapier runs its integration checks (all pass locally with `npx zapier-platform validate`) and reviews the integration before listing it in the App Directory.

Later versions: bump `version` in `package.json`, `zapier push`, test, then `zapier promote <version>` and `zapier migrate <old> <new>` to move existing users.

MIT licensed. Contact: antoine@polarrank.ai
