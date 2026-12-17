# Polar Rank for Make

A [Make](https://www.make.com) custom app for [Polar Rank](https://polarrank.ai). Polar Rank's agents write, fact-check and publish the articles that get a business named in Google and ChatGPT. The files here follow Make's local app layout (`makecomapp.json` plus one `<component>.<code>.iml.json` file per code tab), so the app can be pasted into Make's web editor or deployed with Make's VS Code extension.

## Components

| Component | Make ID | Type | Files |
| --- | --- | --- | --- |
| Base | | | `general/base.iml.json` (base URL `https://polarrank.ai/api/v1`, `Authorization: Bearer {{connection.apiKey}}`, API error messages, header hidden from logs) |
| Connection | `polarrank` | Basic | `connections/polarrank/` (API key; verified with `GET /whoami`; labelled with the workspace name) |
| RPC | `listSites` | | `rpcs/list-sites/` (the Site dropdown) |
| Module | `watchPublishedArticles` | Trigger (polling) | `modules/watch-published-articles/` |
| Module | `generateArticle` | Action (create) | `modules/generate-article/` |
| Module | `getArticle` | Action (read) | `modules/get-article/` |
| Module | `addKeywords` | Action (create) | `modules/add-keywords/` |
| Module | `saveKnowledge` | Action (create) | `modules/save-knowledge/` |
| Module | `approveArticle` | Action (update) | `modules/approve-article/` |
| Module | `publishArticle` | Action (update) | `modules/publish-article/` |
| Module | `makeApiCall` | Universal | `modules/make-api-call/` |

Module labels and descriptions are in `makecomapp.json`. Module groups are in `modules/groups.json`.

## Option A: create the app in Make's web editor (copy and paste)

1. Sign in to Make and open **Custom apps** in the left menu (enable it under your profile if it is hidden). Click **Create a new app** and fill in:
   - Name: `polar-rank`
   - Label: `Polar Rank`
   - Description: `Polar Rank's agents write, fact-check and publish the articles that get your business named in Google and ChatGPT.`
   - Theme: `#0b1220`
   - Language: English · Audience: Global
   - Logo: upload `icon.png` (512x512)
2. **Base** tab: replace the content with `general/base.iml.json`. Save.
3. **Connections** > **Create a new connection**: Label `Polar Rank`, Type `Basic connection`. Paste:
   - Communication: `connections/polarrank/polarrank.communication.iml.json`
   - Parameters: `connections/polarrank/polarrank.params.iml.json`
4. **Remote procedures** > **Create a new remote procedure**: Name `listSites`, Label `List sites`, Connection `Polar Rank`. Paste:
   - Communication: `rpcs/list-sites/list-sites.communication.iml.json`
   - Parameters: `rpcs/list-sites/list-sites.params.iml.json`

   The RPC name must be exactly `listSites`; the modules use `rpc://listSites`.
5. **Modules** > **Create a new module**, once per row below (Template: Blank, Connection: `Polar Rank`, label and description from `makecomapp.json`). In each module paste the five files of its folder into the matching tabs: Communication (`*.communication.iml.json`), Static parameters (`*.static-params.iml.json`), Mappable parameters (`*.mappable-params.iml.json`), Interface (`*.interface.iml.json`), Samples (`*.samples.iml.json`).

   | Type | Name | Label | Folder |
   | --- | --- | --- | --- |
   | Trigger (polling) | `watchPublishedArticles` | Watch published articles | `modules/watch-published-articles/` |
   | Action | `generateArticle` | Generate an article | `modules/generate-article/` |
   | Action | `getArticle` | Get an article | `modules/get-article/` |
   | Action | `addKeywords` | Add keywords | `modules/add-keywords/` |
   | Action | `saveKnowledge` | Save knowledge | `modules/save-knowledge/` |
   | Action | `approveArticle` | Approve an article | `modules/approve-article/` |
   | Action | `publishArticle` | Publish an article | `modules/publish-article/` |
   | Universal (REST) | `makeApiCall` | Make an API call | `modules/make-api-call/` |

   For the polling trigger, Make asks for an Epoch tab too; leave it empty (the trigger starts from new articles).
6. Optional: on the Modules page, arrange the modules into the groups in `modules/groups.json` (Articles, Planning, Other), and paste `general/readme.md` into the app's documentation.
7. Test: create a scenario, add **Polar Rank > Watch published articles**, create a connection with a real key from [polarrank.ai/app/settings](https://polarrank.ai/app/settings) (a wrong key shows `[401] This API key is invalid or revoked.`), pick a site and run once. Then try **Generate an article** and **Get an article**.

## Option B: deploy with the VS Code extension

1. Install **Make Apps Editor** (`integromat.apps-sdk`) in VS Code and add your Make environment with a Make API token that has the `sdk-apps` scopes.
2. In Make, create the empty app as in Option A step 1.
3. Open this folder in VS Code, right-click `makecomapp.json` > **Deploy to Make** > **Deploy into another app**, and replace the `-FILL-ME-` values of the new origin (`baseUrl` of your zone, e.g. `https://eu1.make.com/api`; `appId` `polar-rank`; `appVersion` 1; `apikeyFile` `.secrets/apikey`, which is gitignored).
4. Deploy again and choose **Deploy as new remote ... (and Apply for all unmapped)** so every component is created. Don't commit the origin's `idMapping` if the repo is shared.

## Publish and request review (maintainers)

1. In Make: open the app > **Publish** (top right) to make it public. Anyone with the link can now install it.
2. Click **Request review**. Make reviews the app against its [app review guidelines](https://developers.make.com/custom-apps-documentation/app-review): labels and help texts, error handling, a working connection test, and the universal module restricted to the app's own base URL (it is: the URL is relative to `https://polarrank.ai/api/v1`). Give the reviewers a Polar Rank test account and API key with at least one site.
3. Once approved, Polar Rank appears in Make's app directory for every user.

MIT licensed. Contact: antoine@polarrank.ai
