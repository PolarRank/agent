# Polar Rank for Asana

Polar Rank's agents write, fact-check and publish the articles that get a business named in Google and ChatGPT. This integration puts Polar Rank's work into Asana, where the team already tracks what it has to do.

- **An article is ready for review** → a task in the project you picked, with the article's title, the site, a **Review it** link and a signed **Approve it** link (approving takes one click and no Polar Rank login).
- **AI stopped recommending you for a question and names a competitor instead** → a task with the question, the competitors AI recommends now, and a link to the page in Polar Rank that wins it back.

The integration is server-side, in the Polar Rank app (`StalkC/polarrank`: `src/lib/integrations/task-apps.ts`, `src/lib/hooks.ts`, routes `/api/asana/connect` and `/api/asana/callback`). Tasks are created through Polar Rank's alert queue, with retries.

## Set it up (users)

1. In Polar Rank, open **Settings › Alerts** and click **Connect Asana**.
2. Approve Polar Rank in Asana.
3. Back in Polar Rank, pick the project the tasks go to and which events create one (by default: articles ready for review, and questions AI gives to a competitor). Click **Save**, then **Send test**.

Change the project or events at any time with **Change**. **Remove** disconnects it. You can also revoke Polar Rank in Asana under **Settings › Apps**.

## OAuth app (maintainers)

Create it once at <https://app.asana.com/0/my-apps> (**Create new app**):

| Setting | Value |
| --- | --- |
| App name | Polar Rank |
| OAuth › Redirect URL | `https://polarrank.ai/api/asana/callback` |
| OAuth › Permission scopes | `workspaces:read`, `projects:read`, `tasks:write` (no others; Full permissions off) |
| Manage distribution | **Any workspace** (required for the App Directory) |
| Icon | [`assets/icon-512.png`](assets/icon-512.png) (128×128 copy: `assets/icon-128.png`) |

Then set these in Vercel (Production), and redeploy. The **Connect Asana** button stays hidden until both are set:

```
ASANA_APP_CLIENT_ID=...
ASANA_APP_CLIENT_SECRET=...
```

### Scopes and why

| Scope | Why |
| --- | --- |
| `workspaces:read` | List the workspaces the person belongs to, to find their projects. |
| `projects:read` | List the projects (not archived) so the owner can pick where tasks go. |
| `tasks:write` | Create one task per alert in the chosen project. Polar Rank never edits or deletes tasks. |

Tokens: authorization code with a refresh token. Access tokens last one hour and are renewed before they expire, or after a 401. Tokens are stored encrypted (AES-256-GCM).

The OAuth `state` is signed, expires after 30 minutes, and is bound to the workspace. A mismatch or a denied request is refused, and the person is sent back to Settings with the reason.

## App Directory listing

Submit it from the developer console: <https://app.asana.com/0/my-apps> › Polar Rank › **Submit for review**. Every field is in [`listing.json`](listing.json):

- App name, short description and long description. The long description is over 250 characters, as Asana requires.
- Company name and URL, landing page URL, support URL and privacy policy URL.
- Setup instructions.
- Category.

Images ([`assets/`](assets/)):

- The icon.
- `screenshot-1-connect.png`, `screenshot-2-project.png` and `screenshot-3-connected.png`, 1600×1000. They are taken from the real Polar Rank UI, running against a demo workspace ("Northwind"), not customer data.

Asana also asks for:

- **A screencast of 30 s to 2 min.** Record it after the app exists: connect, pick a project, **Send test**, then show the task in Asana.
- **A reviewer test account.** Put a Polar Rank login in the setup instructions.

Privacy: <https://polarrank.ai/privacy> · Terms: <https://polarrank.ai/terms> · Support: antoine@polarrank.ai
