# Polar Rank for Claude

Ask Claude which brands ChatGPT, Gemini and Perplexity recommend for your customers’ questions and which pages they cite. Try “Compare my last two visibility reports and show me where competitors appeared instead of my site.”

Install in Claude Code with `/plugin install polarrank --marketplace PolarRank/agent`.

## Connect a website

Sign in to Polar Rank through OAuth when Claude prompts you. Choose one website in your workspace and the permissions to grant. The plugin includes four skills and connects to the [hosted MCP server](https://polarrank.ai/api/mcp) over HTTPS. It runs no local programs. The server provides the tools, which can change over time.

## Data and actions

Claude sends each tool’s inputs to Polar Rank. These can include your website address, keywords, questions and article text.

**Saved reports.** Reading a saved report returns the answers and citations collected during that check. It does not send the questions to the models again.

**New visibility checks.** Polar Rank sends questions about your site to the enabled services, which can include OpenAI (ChatGPT), Google (Gemini) and Perplexity. Some checks also use xAI (Grok), Anthropic (Claude) or Meta AI. These services generate the answers shown in the report. Requests can go directly to a provider or through OpenRouter.

**Article generation.** Polar Rank sends the topic and relevant site information to OpenRouter, which routes the request to a provider running a DeepSeek model. That model writes the article. When review is enabled, a Qwen model from Alibaba reviews the draft through OpenRouter. Polar Rank can also use Qwen models for illustrations and search providers for research.

## Permissions

- With the default permissions, Claude can check recommendations and retrieve workspace details, reports, keywords and articles for the selected site.
- With permission to create content, Claude can add keywords, generate or import articles and draft outreach for review. Article generation counts against your plan’s quota. Claude can research public links, record confirmed events and verify placements. The server cannot send outreach. Where available, sponsored plans require separate owner review and payment in Polar Rank.
- With publishing access, Claude can request publication of an article. Polar Rank requires approval by default. If your site allows automatic publishing and you opt in during authorization, a request can make an article live without a separate approval step.

[Documentation](https://polarrank.ai/mcp) · [Privacy policy](https://polarrank.ai/privacy) · [Terms](https://polarrank.ai/terms) · [Support](mailto:antoine@polarrank.ai)
