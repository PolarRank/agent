# Polar Rank for Airtable

An [Airtable extension](https://airtable.com/developers/extensions) (`@airtable/blocks` 3, React 19) for [Polar Rank](https://polarrank.ai). It syncs one Polar Rank website's keywords and articles into two tables (status, dates, search volume, published URLs) and sends keywords from any text column in the base to Polar Rank's plan.

## How it works

| Piece | Where | What it does |
| --- | --- | --- |
| Settings | [`frontend/app.tsx`](frontend/app.tsx) | The user pastes a Polar Rank API key, checks it, and picks a website. Key and website are saved in the extension's `globalConfig` (Airtable's storage for extension settings) |
| Tables | [`frontend/tables.ts`](frontend/tables.ts), [`frontend/schema.ts`](frontend/schema.ts) | Creates `Polar Rank keywords` and `Polar Rank articles` on first sync (or reuses them by saved table ID, so the user can rename them) and re-adds any field that was deleted |
| Sync | [`frontend/sync.ts`](frontend/sync.ts) | One-way, Polar Rank to Airtable. Upserts by Polar Rank ID, writes only changed cells, in batches of 50; never deletes rows. Published URLs come from `GET /articles/{id}` (up to 40 lookups per sync; the rest follow next sync) |
| Send keywords | `SendKeywords` in `app.tsx` | Reads a chosen text column (one keyword per cell or line), dedupes, and posts to `POST /sites/{id}/keywords` in chunks of 200. Polar Rank dedupes again on its side |
| API | [`frontend/api.ts`](frontend/api.ts) | `https://polarrank.ai/api/v1`, `Authorization: Bearer rp_live_...` |

### Tables

**Polar Rank keywords**: Keyword, Polar Rank ID, Status, Monthly searches, Difficulty, Intent, Scheduled for, Article ID.
**Polar Rank articles**: Title, Polar Rank ID, Status, Keyword, Meta description, Word count, Created, Scheduled for, Published, Published URL, Cover image URL.

## Develop and test

```bash
cd integrations/airtable
npm install
npm run typecheck
npm test                    # node:test, 8 tests, no network
npm run build               # esbuild production bundle into build/
npm audit                   # must be 0 for marketplace review
npx block run               # needs .block/remote.json (see below)
```

## Listing

| Field | Value |
| --- | --- |
| Name | Polar Rank |
| Publisher | Polar Rank |
| Icon | [`assets/icon-512.png`](assets/icon-512.png) |
| Short description | Your content plan and every published article, live in your base. |
| Category | Marketing |
| Support email | antoine@polarrank.ai |
| Support URL | https://polarrank.ai |
| Privacy policy | https://polarrank.ai/privacy |
| Terms | https://polarrank.ai/terms |
| External services | `https://polarrank.ai/api/v1` (Polar Rank's REST API) |

**Long description**

Your editorial calendar lives in Airtable, but your articles live in Polar Rank, so the base is always a week behind. Someone copies statuses by hand, a published URL never makes it in, and the keyword list your team built in Airtable sits there unused.

With Polar Rank in your base, every keyword and article from your website lands in two tables with its status, dates, search volume and live URL, refreshed whenever you press Sync. Keyword ideas you collect in any table go straight into Polar Rank's plan.

Paste a Polar Rank API key to start. No account yet? Polar Rank writes, fact-checks and publishes the articles that get your business named in Google and ChatGPT.

### Permissions and why

| Access | Why |
| --- | --- |
| Create tables and fields | Creates the two Polar Rank tables on first sync, and re-adds a field the user deleted |
| Create and update records | Writes keywords and articles into those two tables. It never deletes records |
| Read one chosen table and field | Reads only the column the user picks for "Send keywords" |
| Network: `polarrank.ai` | Reads websites, keywords, articles and publications; adds keywords. HTTPS only |
| `globalConfig` | Stores the API key, chosen website and table IDs. The settings screen tells the user that every collaborator of the base can read it, and to make a key for one website they can revoke any time |

Only collaborators who can edit the base can change the settings or sync; others are told so. No `eval`, no remote code.

### Screenshots

[`screenshots/`](screenshots): `1-connect.png`, `2-synced.png`, `3-sent.png`, rendered headless (Playwright, 520x640 @2x) from the extension's real React code with Polar Rank's own website data (`screenshots/polarrank-site.json`, the 8 articles published on polarrank.ai, with their live URLs). Only the Airtable SDK (base, tables, globalConfig) is stubbed; the "Content ideas" table in shot 3 is example input. Airtable asks for 1 to 10 screenshots between 300x500 and 1800 wide; these are 1040x1280.

Rebuild: `node screenshots/build.mjs && node screenshots/shoot.mjs`.

### Reviewer instructions

1. Open the example base, add the extension, open its settings (gear), paste the reviewer API key, **Check key**, pick the website, **Save**.
2. **Sync now**: two tables appear, `Polar Rank keywords` and `Polar Rank articles`, filled from the website.
3. In "Send keywords", pick the `Content ideas` table and its `Topic` field, **Send keywords**. The message shows how many Polar Rank added.

## Needs Antoine

These need Antoine's Airtable and Polar Rank accounts, so no agent did them.

1. **Airtable account and base.** Sign in at https://airtable.com, create a base (for example "Polar Rank demo") with a `Content ideas` table and a `Topic` text field. In the base, Extensions > Add an extension > **Build a custom extension**, name it `Polar Rank`, and copy the `appXXX` and `blkXXX` IDs it shows.
2. **Connect this folder to it.** Create a personal access token at https://airtable.com/create/tokens with scope `block:manage` for that base, then:
   ```bash
   cd integrations/airtable
   npx block add-remote appXXX/blkXXX default   # writes .block/remote.json (gitignored)
   npx block set-api-key                        # paste the token when asked
   npx block run                                # then "Edit extension" in Airtable, URL https://localhost:9000
   ```
3. **Release to the base.** `npm run release` (`block release`), and check sync and send in the real base. Retake the screenshots from it if you prefer real-Airtable chrome.
4. **Reviewer material.** Create a Polar Rank API key for one test website (Polar Rank > Settings > API keys). Share the demo base read-only and copy its share link. Record a short walkthrough (settings, sync, send).
5. **Submit.** `npm run submit` (`block submit`), then fill in Airtable's marketplace form with the listing table above, the icon, the screenshots, the reviewer instructions with the test key, the walkthrough video, the base share link, and the external service `https://polarrank.ai/api/v1`.
