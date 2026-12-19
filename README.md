# Polar Rank MCP server

[![Polar Rank MCP server on Glama](https://glama.ai/mcp/servers/PolarRank/agent/badge)](https://glama.ai/mcp/servers/PolarRank/agent)
[![Add to Kiro](https://kiro.dev/images/add-to-kiro.svg)](https://kiro.dev/launch/mcp/add?name=polarrank&config=%7B%22url%22%3A%22https%3A//polarrank.ai/api/mcp%22%2C%22disabled%22%3Afalse%2C%22autoApprove%22%3A%5B%5D%7D)

Your buyers ask ChatGPT, Gemini and Perplexity who to use, and the answer names a competitor. Nothing in your analytics shows it. You only see the deals that never arrive.

With Polar Rank in your agent, you see every buyer question you lose, who gets named in your place and which pages the AI cited to pick them. Then Polar Rank's agents write, fact-check and publish the articles that get you named, without leaving Claude, ChatGPT, Cursor or any MCP client.

- Hosted server (OAuth): `https://polarrank.ai/api/mcp`
- Local stdio server (API key): [`mcp-server/`](mcp-server) in this repo
- Product: [polarrank.ai](https://polarrank.ai) · MCP docs: [polarrank.ai/mcp](https://polarrank.ai/mcp)

## Try it on Glama

The [Polar Rank listing on Glama](https://glama.ai/mcp/servers/PolarRank/agent) lets you browse the server's tools, check its quality score and test it online with the [MCP Inspector](https://glama.ai/mcp/inspector) before you install anything.

## Connect the hosted server

The hosted server signs you in with OAuth on first use. Any client that supports remote MCP servers can use the URL above.

Claude Code:

```bash
claude mcp add --transport http polarrank https://polarrank.ai/api/mcp
```

Claude.ai and ChatGPT: add a custom connector with the URL `https://polarrank.ai/api/mcp`.

Cursor (`~/.cursor/mcp.json`) and other JSON-configured clients:

```json
{
  "mcpServers": {
    "polarrank": { "type": "streamable-http", "url": "https://polarrank.ai/api/mcp" }
  }
}
```

Gemini CLI:

```bash
gemini extensions install https://github.com/PolarRank/agent
```

Claude Code plugin (connector plus four skills):

```bash
/plugin marketplace add PolarRank/agent
/plugin install polarrank@polarrank
```

API keys also work on the hosted server: send `Authorization: Bearer rp_live_...`. Create a key at [polarrank.ai/app/settings](https://polarrank.ai/app/settings).

## ChatGPT package

Build and verify the [portable plugin](integrations/chatgpt) from the repository root with Python 3.9+ and the standard library. Choose an output directory outside the checkout.

```sh
output_dir="$(mktemp -d)"
python3 integrations/chatgpt/build.py "$output_dir"
python3 integrations/chatgpt/build.py --verify "$output_dir"
```

Only `polarrank-chatgpt.zip` is for upload. It contains the portable manifest, OAuth server configuration, one site-scoped skill and the [product logo](https://polarrank.ai/icon-512.png) and [composer icon](https://polarrank.ai/favicon.png). The separate `polar-review.json` mirrors the manifest's test cases. Edit cases in the manifest and rebuild to change them.

Before [submission](https://developers.openai.com/plugins/deploy/submission), verify all listing links and domain ownership, complete OAuth and inspect the tool scan. Run each case in a fresh conversation with a dedicated sample site that has a completed visibility check, competing recommendations, mentions without citations and sample articles. Provide reviewer access and a walkthrough URL in the dashboard. Keep credentials out of the repository and package.

The generic Agent Plugins 1.0.0 MCP schema rejects server extensions. This package follows [OpenAI's OAuth format](https://developers.openai.com/plugins/build/plugins), which requires the server's `extensions["com.openai"].auth` object. The builder checks this configuration offline. Only an upload can confirm dashboard acceptance.

## Tools

Hosted server (what a key or OAuth grant may call depends on its access level):

| Tool | What it does |
| --- | --- |
| `check_ai_visibility` | Asks ChatGPT, Gemini and Perplexity five buyer questions about a site and returns who they recommend instead |
| `get_gaps` | Questions where AI names others, with the brands named and the pages cited |
| `get_visibility_snapshot`, `compare_visibility` | Latest saved check and the change since a previous week |
| `get_citation_gaps`, `list_citation_opportunities` | Answers that never cite your domain, and the lists AI quotes that you are missing from |
| `find_competitor_backlinks`, `get_backlink_gaps` | Inspect sampled pages and retrieve verified gaps |
| `discover_outreach`, `get_outreach_queue`, `record_outreach_event`, `get_outreach_status`, `verify_placement` | Research contacts, review drafts, track events and verify placements. Email stays in your own client |
| `recommend_backlink_plan`, `create_backlink_order`, `list_backlink_orders` | Where enabled, review sponsored options and proofs. Only the site owner can complete checkout in Polar Rank |
| `prepare_outreach` | Drafts a pitch to one cited list for human review; never sends |
| `add_keywords`, `set_focus`, `create_articles` | Plan topics and have Polar Rank's agents write articles |
| `list_articles`, `approve`, `publish` | Review drafts, approve them and publish to the connected site |
| `get_results`, `list_clients`, `client_report` | Results over time, and agency client reports |
| `polarrank_*` | Lower-level site, keyword, article, knowledge and integration actions |

Local stdio server (`mcp-server/`): `whoami`, `sites_list`, `sites_get`, `keywords_list`, `keywords_add`, `articles_list`, `articles_get`, `articles_generate`, `articles_approve`, `articles_publish`, `knowledge_add`, `knowledge_list`, `integrations_list`. Each calls the [Polar Rank REST API](https://polarrank.ai/mcp) with your API key.

## Run it locally (stdio)

For the hosted tool set over stdio, use `src/hosted.mjs` instead of `src/index.mjs` in the example below. It discovers the tools authorized for the API key, including visibility checks and backlink research. The original entry point retains its REST tool names. After installing the local package, the corresponding commands are `polarrank-mcp-hosted` and `polarrank-mcp`.

```bash
git clone https://github.com/PolarRank/agent && cd agent/mcp-server && npm install
```

```json
{
  "mcpServers": {
    "polarrank": {
      "command": "node",
      "args": ["/path/to/agent/mcp-server/src/index.mjs"],
      "env": { "POLARRANK_API_KEY": "${POLARRANK_API_KEY}" }
    }
  }
}
```

Or with Docker: `docker build -t polarrank-mcp . && docker run -i --rm -e POLARRANK_API_KEY polarrank-mcp`.

## Public skills

Run `npx skills add PolarRank/agent` and select the skills you want, or copy individual directories from [skills](skills). The first three work with material you provide.

| Skill | Try it |
| --- | --- |
| aeo-page-review | “Which sentence answers this buyer question? Rewrite it using only facts from this page.” |
| citation-gap | “Compare these two answers. Which brands were mentioned and which sites were actually cited?” |
| backlink-brief | “Check this directory entry and draft a note for its editor. Leave it unsent.” |
| polarrank | “Compare my saved checks and show one verified competitor backlink.” Requires a connected workspace. |

The skills package contains instructions only. Running `npm pack` in this repository builds the installable archive. No publishing credentials or hosted service code are needed.

To verify a checkout, run `npm ci --prefix mcp-server` and then `npm test` at the repository root. Tests use a simulated MCP endpoint.

## Integrations

| Folder | What it is | Install |
| --- | --- | --- |
| [`cli/`](cli) | `polarrank` command-line tool (Node 20+, no dependencies) | `npm install -g ./cli (from a clone)` |
| [`integrations/n8n/`](integrations/n8n) | n8n community nodes: Polar Rank (sites, articles, keywords, knowledge) and Polar Rank Trigger (new published article) | n8n > Settings > Community Nodes > `n8n-nodes-polarrank` |
| [`integrations/zapier/`](integrations/zapier) | Zapier integration: New Published Article trigger, Generate/Approve/Publish Article, Add Keywords, Add Knowledge, Find Article | Zapier App Directory: Polar Rank |
| [`integrations/linear/`](integrations/linear) | Linear: an issue for each article to review and each question AI gives to a competitor (OAuth app in polarrank.ai) | Linear Integration Directory |
| [`integrations/asana/`](integrations/asana) | Asana: a task for each article to review and each question AI gives to a competitor (OAuth app in polarrank.ai) | Asana App Directory |
| [`integrations/make/`](integrations/make) | Make custom app: Watch published articles, Generate/Get/Approve/Publish an article, Add keywords, Save knowledge, Make an API call | Make: Polar Rank app |
| [`integrations/canva/`](integrations/canva) | Canva app: lists a website's published articles and adds title, description, stats and cover image to the design (Polar Rank OAuth) | Canva Apps Marketplace: Polar Rank |
| [`integrations/airtable/`](integrations/airtable) | Airtable extension: syncs a website's keywords and articles into two tables, sends keywords from any column | Airtable Marketplace: Polar Rank |

All of them call the [Polar Rank REST API](openapi.json) with an API key from [polarrank.ai/app/settings](https://polarrank.ai/app/settings).

## Links

- [Polar Rank](https://polarrank.ai)
- [Free AI visibility check](https://polarrank.ai/check)
- [Integrations: WordPress, Shopify, Webflow, Framer, Next.js, GitHub](https://polarrank.ai/integrations)
- [Privacy policy](https://polarrank.ai/privacy) · [Terms](https://polarrank.ai/terms)
- Support: antoine@polarrank.ai

MIT licensed.
