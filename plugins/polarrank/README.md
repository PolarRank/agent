# Polar Rank plugin (Agent Plugins v1)

Configuration only: `plugin.json`, `mcp.json` and four skills. It connects your agent to Polar Rank's hosted MCP server at `https://polarrank.ai/api/mcp` (streamable HTTP; sign in with OAuth on first use, or send an API key `rp_live_...` as a Bearer token).

With it, your agent sees which buyer questions ChatGPT, Gemini and Perplexity answer with a competitor, which pages they cite, and can have Polar Rank write, approve and publish articles to your site.

Disclosure: no local code runs. Every tool call goes to polarrank.ai. Tools that approve, publish or prepare outreach change things on your site or account, so the package marks the server untrusted and the agent asks before running them. Backlink research can save prospects and drafts. Email stays with the user. Sponsored orders require owner checkout in Polar Rank. The tool set is served by the remote server and is not fixed by the pinned commit.

Docs: https://polarrank.ai/mcp · Privacy: https://polarrank.ai/privacy · Support: antoine@polarrank.ai
