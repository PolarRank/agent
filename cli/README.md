# polarrank (CLI)

Polar Rank from the terminal. [Polar Rank](https://polarrank.ai)'s agents write, fact-check and publish the articles that get your business named in Google and ChatGPT. This CLI lists your sites, starts articles, adds keywords and knowledge, and approves or publishes, over the [Polar Rank REST API](https://polarrank.ai/mcp).

Node 20 or newer. No dependencies.

## Install

```bash
git clone https://github.com/PolarRank/agent
cd agent
npm install -g ./cli
polarrank --help
```

Create an API key at [polarrank.ai/app/settings](https://polarrank.ai/app/settings), then:

```bash
export POLARRANK_API_KEY=rp_live_...
polarrank whoami
```

## Commands

| Command | What it does |
| --- | --- |
| `polarrank whoami` | Workspace, plan and articles left this month |
| `polarrank sites` | Your sites and their ids |
| `polarrank articles <site_id> [--status review\|approved\|published]` | A site's articles, newest first |
| `polarrank article <article_id> [--content]` | One article, where it was published; `--content` prints the markdown |
| `polarrank write <site_id> <keyword>` | Polar Rank's agents research, write and fact-check an article (uses one article of your monthly quota, takes a few minutes) |
| `polarrank keywords add <site_id> <kw...>` | Add keywords to the site's plan (quote keywords with spaces) |
| `polarrank knowledge add <site_id> --url <url>` | Save a page, PDF, YouTube video or podcast; facts from it are used and never contradicted |
| `polarrank knowledge add <site_id> --text "<text>" [--title "<title>"]` | Save pasted text as knowledge |
| `polarrank approve <article_id>` | Approve so it publishes on its scheduled day |
| `polarrank publish <article_id>` | Publish now to every connected integration (WordPress, Shopify, Webflow, Framer, Next.js, GitHub, webhook) |

Add `--json` to any command to print the API's `data` object as JSON, for scripts and `jq`:

```bash
polarrank sites --json | jq -r '.sites[0].id'
```

Errors go to stderr with exit code 1, e.g. `polarrank: This API key is invalid or revoked. (HTTP 401)`.

`POLARRANK_API_URL` overrides the API base (default `https://polarrank.ai/api/v1`).

## Publish to npm (maintainers)

```bash
cd cli
npm login                 # as the Polar Rank npm account
npm pack --dry-run        # check the file list: bin/polarrank.mjs, package.json, README.md
npm publish --access public
```

Bump `version` in `package.json` before each new release (`npm version patch`).

MIT licensed. Contact: antoine@polarrank.ai
