#!/usr/bin/env node
// Polar Rank CLI: a thin client over https://polarrank.ai/api/v1 (spec: ../openapi.json). No dependencies.
import { parseArgs } from "node:util";
import { readFileSync } from "node:fs";

const BASE = (process.env.POLARRANK_API_URL || "https://polarrank.ai/api/v1").replace(/\/$/, "");
const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

const HELP = `polarrank ${VERSION} - Polar Rank from the terminal

Usage: polarrank <command> [args] [--json]

Commands:
  whoami                                  Workspace, plan and articles left this month
  sites                                   List your sites and their ids
  articles <site_id> [--status <s>]       List a site's articles (status: review, approved, published...)
  article <article_id> [--content]        One article; --content prints its markdown
  write <site_id> <keyword...>            Have Polar Rank's agents write an article (uses 1 article of quota)
  keywords add <site_id> <kw...>          Add keywords to a site's plan
  knowledge add <site_id> --url <url>     Save a page, PDF, YouTube video or podcast as knowledge
  knowledge add <site_id> --text <text>   Save pasted text as knowledge (--title optional)
  approve <article_id>                    Approve an article so it publishes on its scheduled day
  publish <article_id>                    Publish now to every connected integration

Options:
  --json        Print the raw API response data as JSON
  -h, --help    Show this help
  -v, --version Show the version

Environment:
  POLARRANK_API_KEY   Your API key (rp_live_...). Create one at https://polarrank.ai/app/settings

Docs: https://polarrank.ai/mcp`;

class CliError extends Error {}

async function api(method, path, body) {
  const key = process.env.POLARRANK_API_KEY;
  if (!key) throw new CliError("POLARRANK_API_KEY is not set. Create a key at https://polarrank.ai/app/settings, then: export POLARRANK_API_KEY=rp_live_...");
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "User-Agent": `polarrank-cli/${VERSION}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    throw new CliError(`Could not reach ${BASE}: ${e.cause?.message || e.message}`);
  }
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { throw new CliError(`HTTP ${res.status} from ${path}: ${text.slice(0, 200)}`); }
  if (!res.ok || json.ok === false) throw new CliError(`${json.error || `HTTP ${res.status}`} (HTTP ${res.status})`);
  return json.data;
}

const enc = encodeURIComponent;
const need = (v, name) => { if (!v) throw new CliError(`Missing <${name}>. Run polarrank --help.`); return v; };
const table = (rows, cols) => {
  if (!rows.length) return "(none)";
  const w = cols.map((c) => Math.min(60, Math.max(c.length, ...rows.map((r) => String(r[c] ?? "").length))));
  const line = (vals) => vals.map((v, i) => String(v ?? "").slice(0, w[i]).padEnd(w[i])).join("  ").trimEnd();
  return [line(cols), ...rows.map((r) => line(cols.map((c) => r[c])))].join("\n");
};

async function run(argv) {
  const { values: o, positionals: p } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      json: { type: "boolean" }, help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" },
      status: { type: "string" }, content: { type: "boolean" }, url: { type: "string" }, text: { type: "string" }, title: { type: "string" },
    },
  });
  if (o.version) return console.log(VERSION);
  if (o.help || !p.length) return console.log(HELP);
  const [cmd, ...rest] = p;
  const out = (data, human) => console.log(o.json ? JSON.stringify(data, null, 2) : human(data));

  switch (cmd) {
    case "whoami":
      return out(await api("GET", "/whoami"), (d) =>
        `Workspace: ${d.workspace?.name ?? "?"} (${d.workspace?.id ?? "?"})\nPlan: ${d.plan?.name ?? "?"} - ${d.plan?.articles_per_month ?? "?"} articles/month\nArticles left this month: ${d.articles_left ?? "?"}`);
    case "sites":
      return out(await api("GET", "/sites"), (d) => table(d.sites ?? [], ["id", "name", "url", "language"]));
    case "articles": {
      const site = need(rest[0], "site_id");
      const q = o.status ? `?status=${enc(o.status)}` : "";
      return out(await api("GET", `/sites/${enc(site)}/articles${q}`), (d) => table(d.articles ?? [], ["id", "status", "title", "published_at"]));
    }
    case "article": {
      const id = need(rest[0], "article_id");
      return out(await api("GET", `/articles/${enc(id)}${o.content ? "?include_content=1" : ""}`), (d) => {
        const a = d.article ?? {};
        const lines = [`${a.title ?? "(untitled)"}`, `id: ${a.id}  status: ${a.status}${a.progress ? ` (${a.progress})` : ""}`, `keyword: ${a.keyword ?? ""}`];
        if (a.published_at) lines.push(`published: ${a.published_at}`);
        for (const pub of d.publications ?? []) lines.push(`-> ${pub.integration ?? pub.kind}: ${pub.status}${pub.url ? ` ${pub.url}` : ""}${pub.error ? ` (${pub.error})` : ""}`);
        if (a.error) lines.push(`error: ${a.error}`);
        if (o.content && a.content_markdown) lines.push("", a.content_markdown);
        return lines.join("\n");
      });
    }
    case "write": {
      const site = need(rest[0], "site_id");
      const keyword = need(rest.slice(1).join(" "), "keyword");
      return out(await api("POST", `/sites/${enc(site)}/articles/generate`, { keyword }), (d) =>
        `Writing started: article ${d.article_id} (${d.status}). It takes a few minutes; check with: polarrank article ${d.article_id}`);
    }
    case "keywords": {
      if (rest[0] !== "add") throw new CliError("Usage: polarrank keywords add <site_id> <kw...>");
      const site = need(rest[1], "site_id");
      const keywords = rest.slice(2);
      if (!keywords.length) throw new CliError("Give at least one keyword. Quote keywords that contain spaces.");
      return out(await api("POST", `/sites/${enc(site)}/keywords`, { keywords }), () => `Added ${keywords.length} keyword${keywords.length > 1 ? "s" : ""}.`);
    }
    case "knowledge": {
      if (rest[0] !== "add") throw new CliError("Usage: polarrank knowledge add <site_id> --url <url> | --text <text>");
      const site = need(rest[1], "site_id");
      if (!o.url === !o.text) throw new CliError("Pass exactly one of --url or --text.");
      const body = o.url ? { url: o.url } : { text: o.text };
      if (o.title) body.title = o.title;
      return out(await api("POST", `/sites/${enc(site)}/knowledge`, body), (d) => d.message || `Saved knowledge ${d.knowledge_id}.`);
    }
    case "approve": {
      const id = need(rest[0], "article_id");
      return out(await api("POST", `/articles/${enc(id)}/approve`), () => `Approved ${id}. It publishes on its scheduled day.`);
    }
    case "publish": {
      const id = need(rest[0], "article_id");
      return out(await api("POST", `/articles/${enc(id)}/publish`), () => `Publishing ${id} to every connected integration. Check with: polarrank article ${id}`);
    }
    default:
      throw new CliError(`Unknown command "${cmd}". Run polarrank --help.`);
  }
}

run(process.argv.slice(2)).catch((e) => {
  if (e instanceof CliError || e?.code?.startsWith?.("ERR_PARSE_ARGS")) {
    console.error(`polarrank: ${e.message}`);
    process.exit(1);
  }
  throw e;
});
