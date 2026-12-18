# n8n-nodes-polarrank

n8n community nodes for [Polar Rank](https://polarrank.ai). Polar Rank's agents write, fact-check and publish the articles that get a business named in Google and ChatGPT. These nodes let an n8n workflow start articles, feed keywords and knowledge, approve and publish, and react when an article goes live.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Trigger](#trigger) · [Publishing](#publishing-maintainers)

## Installation

In n8n: **Settings > Community Nodes > Install**, enter `n8n-nodes-polarrank`, accept the risk prompt and install. See n8n's [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/).

Self-hosted from the command line:

```bash
cd ~/.n8n/nodes && npm install n8n-nodes-polarrank
```

## Credentials

1. Create an API key at [polarrank.ai/app/settings](https://polarrank.ai/app/settings) (`rp_live_...`). Use a key with full access if the workflow publishes.
2. In n8n, add a **Polar Rank API** credential and paste the key.
3. n8n tests it with `GET https://polarrank.ai/api/v1/whoami`. A wrong key shows `This API key is invalid or revoked.`

## Operations

**Polar Rank** node (also usable as an AI Agent tool):

| Resource | Operations |
| --- | --- |
| Site | Get, Get Many |
| Article | Generate (Polar Rank writes and fact-checks an article for a keyword; uses one article of quota, takes a few minutes), Get (optionally with Markdown and HTML), Get Many (filter by status), Approve, Publish, Import (your own Markdown) |
| Keyword | Add (comma-separated, up to 200) |
| Knowledge | Add (a URL of a page, PDF, YouTube video or podcast, or pasted text), Get Many |

A typical workflow: **Generate** an article, **Wait** 10 minutes, **Get** it until `status` is `review`, then **Approve** or **Publish**.

## Trigger

**Polar Rank Trigger** polls a site for newly published articles (status `published`) and emits one item per new article with its title, slug, keyword, `published_at` and URLs. The first activation only records what is already published, so old articles are not replayed. A manual test run returns the latest published article so you can map its fields.

## Development

```bash
npm install
npm run build   # n8n-node build
npm run lint    # n8n-node lint
npm run dev     # n8n with this package loaded, http://localhost:5678
```

## Publishing (maintainers)

n8n requires GitHub Actions provenance for verification. The [release workflow](https://github.com/PolarRank/agent/blob/master/.github/workflows/publish-n8n.yml) runs `npm run release` in Actions. The n8n CLI lints, builds and publishes with provenance. Pull requests run an offline dry run without publishing credentials.

For the first release, create a short-lived npm granular token that can create this package and bypass 2FA for automated publishing. Store it in the `NPM_TOKEN` Actions secret in `PolarRank/agent`. Revoke the token and delete the secret after publication.

Tag the merged commit from the repository root. The initial version is `0.1.0`.

```bash
git fetch origin master &&
  git tag n8n-v0.1.0 origin/master &&
  git push origin refs/tags/n8n-v0.1.0
```

Check the package page on npmjs.com for the provenance badge and run `npx --ignore-scripts @n8n/scan-community-package n8n-nodes-polarrank`.

For later releases, run `npm version patch --no-git-tag-version` in `integrations/n8n`, update the changelog and merge the changes into `master`. Use the new version in the tag. Before the next release, [configure a trusted publisher](https://docs.npmjs.com/trusted-publishers/) in npm for GitHub Actions with owner `PolarRank`, repository `agent` and workflow `publish-n8n.yml`. The first publish using that configuration must succeed within 48 hours.

Submit for verification (once, after the first publish): sign in at the [n8n Creator Portal](https://creators.n8n.io/nodes) and submit `n8n-nodes-polarrank`. n8n reviews it against the [verification requirements](https://docs.n8n.io/integrations/creating-nodes/deploy/submit-community-nodes/): MIT license, no runtime dependencies, `n8n-node lint` passing, n8n UX guidelines, README with usage. Once verified, the nodes show in the n8n nodes panel, n8n Cloud included.

## Resources

- [Polar Rank REST API (OpenAPI)](https://github.com/PolarRank/agent/blob/master/openapi.json)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)

## License

MIT. Contact: antoine@polarrank.ai
