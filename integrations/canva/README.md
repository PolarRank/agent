# Polar Rank for Canva

A [Canva app](https://www.canva.dev/docs/apps/) (Canva Developers SDK, Design Editor intent) for [Polar Rank](https://polarrank.ai). It lists the published articles of a Polar Rank website and adds an article's title, meta description, key stats (keyword, monthly searches, word count, publish date) and cover image to the open design as text and image elements.

Built from the [canva-apps-sdk-starter-kit](https://github.com/canva-sdks/canva-apps-sdk-starter-kit) (its license: [`CANVA-STARTER-KIT-LICENSE.md`](CANVA-STARTER-KIT-LICENSE.md)).

## How it works

| Piece | Where | What it does |
| --- | --- | --- |
| Manifest | [`canva-app.json`](canva-app.json) | Design Editor intent; permissions `canva:design:content:write` and `canva:asset:private:write` |
| Sign-in | `@canva/user` `auth.initOauth()` | Canva runs the OAuth flow against Polar Rank's OAuth 2.1 server (PKCE S256) and keeps the tokens. The app only ever calls `getAccessToken()`; it never stores a token itself |
| API | [`src/api.ts`](src/api.ts) | `GET https://polarrank.ai/api/v1/sites`, `/sites/{id}/articles?status=published`, `/sites/{id}/keywords` with the Canva-held bearer token |
| Insert | [`src/insert.ts`](src/insert.ts) | `addElementAtPoint` for text; `upload()` + `addElementAtPoint` for the cover (the `/media/{id}` image, MIME type checked first) |
| UI | [`src/intents/design_editor/app.tsx`](src/intents/design_editor/app.tsx) | Connect screen, article list with search and website picker, article detail with "Add everything" and per-element buttons. A revoked token sends the user back to Connect |

Server side (merged in StalkC/polarrank #273): `/api/v1` and `/media` answer CORS (bearer auth only, no cookies), and `/oauth/register` issues confidential clients (`client_secret_basic` or `client_secret_post`), which is what Canva's auth-provider config needs.

## Develop and test

```bash
cd integrations/canva
npm install                 # copies .env.template to .env
npm test                    # jest, 9 tests, no network
npm run lint                # @canva/app-eslint-plugin, --max-warnings=0 in lint:strict
npm run build               # npx @canva/cli apps build -> dist/app.js
npm start                   # dev server for Canva's preview (needs CANVA_APP_ID in .env)
```

`.env` keys: `CANVA_APP_ID`, `CANVA_APP_ORIGIN` (from the Developer Portal), `CANVA_BACKEND_HOST=https://polarrank.ai`.

## Listing

| Field | Value |
| --- | --- |
| App name | Polar Rank |
| Tagline (short description) | Turn your published articles into on-brand graphics in one click. |
| Category | Marketing (secondary: Content & social) |
| Icon | [`assets/icon-512.png`](assets/icon-512.png) (also `assets/icon-128.png`) |
| Privacy policy | https://polarrank.ai/privacy |
| Terms | https://polarrank.ai/terms |
| Support | antoine@polarrank.ai, https://polarrank.ai |
| Website | https://polarrank.ai |

**Long description**

Every article Polar Rank publishes for you should be shared, but the share graphic is where it stalls. You copy the title from one tab, the description from another, hunt down the cover image, retype the numbers, and the post goes out a week late or not at all.

With Polar Rank in Canva, your published articles sit in the side panel. Pick one and its title, description, search numbers and cover image land in your design, ready for a social post, a newsletter header or a Pinterest pin.

Connect your Polar Rank account to start. No account yet? Polar Rank writes, fact-checks and publishes the articles that get your business named in Google and ChatGPT.

### Permissions and why

| Permission | Why |
| --- | --- |
| `canva:design:content:write` | Adds the article's title, description and stats as text elements, and its cover as an image element, to the open design |
| `canva:asset:private:write` | Uploads the article's cover image to the user's Canva uploads so it can be placed in the design |
| OAuth scope `mcp` (Polar Rank) | Reads the user's Polar Rank websites, published articles and keyword search volumes. The token is bound to the one website the user picks on Polar Rank's consent screen |

Network: only `https://polarrank.ai` (`/api/v1/*` and `/media/*` for cover images).

### OAuth / auth provider (Developer Portal > Inside Canva > Authentication)

| Field | Value |
| --- | --- |
| Client ID / Client secret | From the registration command below |
| Credential transfer mode | Header (HTTP Basic) |
| Authorization server URL | `https://polarrank.ai/oauth/authorize` |
| Token exchange URL | `https://polarrank.ai/oauth/token` |
| Revocation URL | leave empty |
| PKCE | On |
| Scope | `mcp` |
| Redirect URL | Shown by Canva on that page (normally `https://www.canva.com/apps/oauth/authorized`); register exactly what it shows |

### Screenshots

[`screenshots/`](screenshots): `1-connect.png`, `2-articles.png`, `3-article.png`, `4-added.png`, rendered headless (Playwright, 360x760 @2x) from the app's real React code with Polar Rank's own website data (`screenshots/polarrank-site.json`, the 8 articles published on polarrank.ai; cover images load live from polarrank.ai). Only the Canva SDK host calls are stubbed. They use Canva's `TestAppUiProvider` outside Canva, so for the store listing retake them inside Canva's preview once the app exists (Canva's listing wants screenshots from inside the editor).

Rebuild: `node screenshots/build.mjs && node screenshots/shoot.mjs`.

### Testing instructions for Canva reviewers

1. Open any design, open Apps > Polar Rank, select **Connect Polar Rank**.
2. Sign in with the reviewer account given in Login details and pick the website on Polar Rank's consent screen.
3. The panel lists the website's published articles. Open one, select **Add everything to design**: title, description, stats and cover appear in the design.

## Needs Antoine

These need Antoine's Canva and Polar Rank accounts, so no agent did them.

1. **Create the app.** https://www.canva.com/developers/apps > Create an app > Public. Name `Polar Rank`. Under **Configuration**, turn on the Design Editor intent (or let the CLI read `canva-app.json`). Copy the App ID and App origin into `integrations/canva/.env` (`CANVA_APP_ID`, `CANVA_APP_ORIGIN`).
2. **Register Canva as a Polar Rank OAuth client.** Copy the Redirect URL from the app's **Authentication** page, then run this yourself so the secret never passes through an agent:
   ```bash
   curl -s -X POST https://polarrank.ai/oauth/register \
     -H 'content-type: application/json' \
     -d '{"client_name":"Canva","redirect_uris":["<Redirect URL from Canva>"],"token_endpoint_auth_method":"client_secret_basic"}'
   ```
   The response shows `client_secret` once. Paste `client_id` and `client_secret` into **Authentication** with the values in the table above.
3. **Upload and test.** `npm run build`, upload `dist/app.js` on **Code upload** (or `npx @canva/cli apps deploy`), open the preview, connect, and add an article. Retake the four screenshots there.
4. **Listing.** Release > App listing details (Text, Media, Links) with the copy above and the icon. Testing instructions: a reviewer Polar Rank login with one website that has published articles, plus the steps above.
5. **Submit.** Release > App status > accept the developer terms > Submit for review. Canva opens a Jira Service Desk ticket for the review.
