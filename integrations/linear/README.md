# Polar Rank for Linear

Polar Rank's agents write, fact-check and publish the articles that get a business named in Google and ChatGPT. This integration puts Polar Rank's work into Linear, where the team already plans its week.

- **An article is ready for review** → an issue in the team you picked, with the article's title, the site, a **Review it** link and a signed **Approve it** link (approving takes one click and no Polar Rank login).
- **AI stopped recommending you for a question and names a competitor instead** → an issue with the question, the competitors AI recommends now, and a link to the page in Polar Rank that wins it back.

The integration is server-side, in the Polar Rank app (`StalkC/polarrank`: `src/lib/integrations/task-apps.ts`, `src/lib/hooks.ts`, routes `/api/linear/connect` and `/api/linear/callback`). Issues are created through Polar Rank's alert queue, with retries, and as the app (`actor=app`), not as the person who connected it.

## Set it up (users)

1. In Polar Rank, open **Settings › Alerts** and click **Connect Linear**.
2. Approve Polar Rank in Linear. Any member of the Linear workspace can do this; no admin is needed unless your workspace restricts app installs.
3. Back in Polar Rank, pick the team the issues go to and which events create one (by default: articles ready for review, and questions AI gives to a competitor). Click **Save**, then **Send test**.

Change the team or events at any time with **Change**. **Remove** disconnects it. You can also revoke Polar Rank in Linear under **Settings › Applications**.

## OAuth app (maintainers)

Create it once, in a Linear workspace owned by Polar Rank, at <https://linear.app/settings/api/applications/new>:

| Field | Value |
| --- | --- |
| Application name | Polar Rank |
| Developer name | Polar Rank |
| Developer URL | https://polarrank.ai |
| Description | Issues for articles to review and for questions AI answers with a competitor. |
| Callback URL | `https://polarrank.ai/api/linear/callback` |
| Public | On (so other workspaces can install it) |
| Icon | [`assets/icon-color-320.png`](assets/icon-color-320.png) |
| Webhooks | Off (not used) |
| Client credentials | Off (not used) |

Then set these in Vercel (Production), and redeploy. The **Connect Linear** button stays hidden until both are set:

```
LINEAR_APP_CLIENT_ID=...
LINEAR_APP_CLIENT_SECRET=...
```

### Scopes and why

| Scope | Why |
| --- | --- |
| `read` | Always granted by Linear. Used to list the workspace's teams (so the owner can pick one) and to read the workspace's name for Settings. |
| `issues:create` | Create one issue per alert in the chosen team. Polar Rank never edits, moves or deletes issues. |

Actor: `app`. Tokens: authorization code with refresh tokens (access tokens last 24 hours and are renewed before they expire; refresh tokens rotate on each renewal). Tokens are stored encrypted (AES-256-GCM).

## Directory listing

Submit at <https://docs.google.com/forms/d/e/1FAIpQLSdYKtml_JsVv-sXuP4_eiT-l-8K6IaoEQrxdAP_7w-mb1-hSQ/viewform> (linked from <https://linear.app/developers/integration-directory>). Every answer is in [`listing.json`](listing.json):

- Email, name, category, short description, install link, built by, website, documentation, and contact.
- Overview, How it works, and Configure.
- MCP: Polar Rank's hosted MCP server, `https://polarrank.ai/api/mcp` (OAuth 2.1, dynamic client registration).

Assets ([`assets/`](assets/)), all PNG:

- `icon-color-320.png`: colour icon, 320×320.
- `icon-mono-white-320.png`: white monochrome icon, 320×320, on a transparent background.
- `showcase-1-connect.png`, `showcase-2-team.png`, `showcase-3-connected.png`: showcase images, 1600×1000. They are taken from the real Polar Rank UI, running against a demo workspace ("Northwind"), not customer data.

Send them with the form as a link, or email them to integrations@linear.app.

The **Agents** questions on the form don't apply. Polar Rank is not a Linear agent, so answer them as not applicable.

Privacy: <https://polarrank.ai/privacy> · Terms: <https://polarrank.ai/terms> · Support: antoine@polarrank.ai
