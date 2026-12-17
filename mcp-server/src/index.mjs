#!/usr/bin/env node
/**
 * Polar Rank MCP server (stdio). Each tool calls the Polar Rank REST API (https://polarrank.ai/api/v1) with your
 * API key. The hosted server at https://polarrank.ai/api/mcp exposes the same actions over streamable HTTP with OAuth.
 *
 * Env: POLARRANK_API_KEY (rp_live_..., from https://polarrank.ai/app/settings), optional POLARRANK_API_URL.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const BASE = (process.env.POLARRANK_API_URL || "https://polarrank.ai/api/v1").replace(/\/$/, "");
const KEY = process.env.POLARRANK_API_KEY || "";
const id = z.string().uuid();

async function api(method, path, body) {
  if (!KEY.startsWith("rp_live_")) throw new Error("Set POLARRANK_API_KEY to your Polar Rank API key (rp_live_...). Create one at https://polarrank.ai/app/settings.");
  const res = await fetch(`${BASE}/${path}`, {
    method,
    headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json", "user-agent": "polarrank-mcp/1.0.0" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
  return json.data;
}

const server = new McpServer({ name: "polarrank", version: "1.0.0" });
const READ = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

function tool(name, title, description, input, annotations, run) {
  server.registerTool(name, { title, description, inputSchema: input, annotations: { title, ...annotations } }, async (args) => {
    try {
      const data = await run(args);
      return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data };
    } catch (e) {
      return { isError: true, content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }] };
    }
  });
}

tool("whoami", "Account and quota", "The workspace this API key belongs to, its plan and how many articles are left this month. Call first to confirm the key works.", {}, READ,
  () => api("GET", "whoami"));

tool("sites_list", "List sites", "List the websites in the workspace with their ids. Use the id with every other site tool.", {}, READ,
  () => api("GET", "sites"));

tool("sites_get", "Get a site", "One website with Polar Rank's analysis of it: what it sells, who buys and the topics it should own.", { site_id: id.describe("Site id from sites_list") }, READ,
  ({ site_id }) => api("GET", `sites/${site_id}`));

tool("keywords_list", "List keywords", "The keywords planned for a site and their status (planned, scheduled, written).", {
  site_id: id.describe("Site id from sites_list"),
  status: z.string().optional().describe("Optional status filter, e.g. planned or scheduled"),
}, READ, ({ site_id, status }) => api("GET", `sites/${site_id}/keywords${status ? `?status=${encodeURIComponent(status)}` : ""}`));

tool("keywords_add", "Add keywords", "Add keywords or buyer questions you want the site to rank for and be named in AI answers for.", {
  site_id: id.describe("Site id from sites_list"),
  keywords: z.array(z.string().min(1)).min(1).max(50).describe("Keywords or questions, one per item"),
}, WRITE, ({ site_id, ...body }) => api("POST", `sites/${site_id}/keywords`, body));

tool("articles_list", "List articles", "Articles for a site with their status (draft, approved, published) and links.", {
  site_id: id.describe("Site id from sites_list"),
  status: z.string().optional().describe("Optional status filter, e.g. draft or published"),
}, READ, ({ site_id, status }) => api("GET", `sites/${site_id}/articles${status ? `?status=${encodeURIComponent(status)}` : ""}`));

tool("articles_get", "Get an article", "One article's title, status, meta description and, if asked, its full content.", {
  article_id: id.describe("Article id from articles_list"),
  include_content: z.boolean().optional().describe("Also return the article body"),
}, READ, ({ article_id, include_content }) => api("GET", `articles/${article_id}${include_content ? "?include_content=1" : ""}`));

tool("articles_generate", "Write an article", "Have Polar Rank's agents research, write and fact-check a new article for a keyword. It arrives as a draft for approval and uses one article from the monthly quota.", {
  site_id: id.describe("Site id from sites_list"),
  keyword: z.string().min(1).describe("The keyword or buyer question the article should win"),
}, WRITE, ({ site_id, ...body }) => api("POST", `sites/${site_id}/articles/generate`, body));

tool("articles_approve", "Approve an article", "Approve a draft so it can be published (or publishes on schedule if the site auto-publishes).", { article_id: id.describe("Article id") }, WRITE,
  ({ article_id }) => api("POST", `articles/${article_id}/approve`));

tool("articles_publish", "Publish an article", "Publish an approved article to the site's connected CMS (WordPress, Shopify, Webflow, Framer, Next.js, GitHub) or hosted blog.", { article_id: id.describe("Article id") },
  { readOnlyHint: false, destructiveHint: false, openWorldHint: true }, ({ article_id }) => api("POST", `articles/${article_id}/publish`));

tool("knowledge_add", "Save knowledge", "Save a page link or pasted text (pricing, product notes, a customer quote) to the site's knowledge. Articles use these facts and never contradict them.", {
  site_id: id.describe("Site id from sites_list"),
  url: z.string().url().optional().describe("A page, PDF, YouTube video or podcast to read"),
  text: z.string().max(60000).optional().describe("Pasted text to save"),
  title: z.string().max(200).optional().describe("Optional title"),
}, WRITE, ({ site_id, ...body }) => api("POST", `sites/${site_id}/knowledge`, body));

tool("knowledge_list", "List knowledge", "The facts saved for a site, with their sources.", { site_id: id.describe("Site id from sites_list") }, READ,
  ({ site_id }) => api("GET", `sites/${site_id}/knowledge`));

tool("integrations_list", "List integrations", "Which publishing destinations (CMS, blog, webhook) are connected for a site.", { site_id: id.describe("Site id from sites_list") }, READ,
  ({ site_id }) => api("GET", `sites/${site_id}/integrations`));

await server.connect(new StdioServerTransport());
