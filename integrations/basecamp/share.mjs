import { fileURLToPath } from "node:url";

const usage = "Usage: node integrations/basecamp/share.mjs <article-id> [--send]";
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
// Match the original string so URL normalization cannot hide extra path segments.
const campfire =
  /^https:\/\/3\.basecamp(?:api)?\.com\/(?<account>[1-9]\d*)\/integrations\/(?<token>[A-Za-z0-9_-]+)\/buckets\/(?<project>[1-9]\d*)\/chats\/(?<chat>[1-9]\d*)\/lines(?:\.json)?$/;

class ShareError extends Error {}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function share(args, env, request = fetch) {
  if (args.length === 1 && args[0] === "--help") return usage;
  const id = args[0]?.toLowerCase();
  const send = args[1] === "--send";
  if (!uuid.test(id) || args.length !== (send ? 2 : 1)) throw new ShareError(usage);

  const { POLARRANK_API_KEY: key, BASECAMP_LINES_URL: url } = env;
  if (!key || !/^rp_live_[A-Za-z0-9_-]+$/.test(key)) {
    throw new ShareError("Set POLARRANK_API_KEY to a read-only workspace key.");
  }
  const room = url && campfire.exec(url)?.groups;
  if ((send || url) && (!room || url.includes("rp_live_"))) {
    throw new ShareError("Set BASECAMP_LINES_URL to the incoming chatbot URL for the intended Campfire.");
  }

  const response = await request(`https://polarrank.ai/api/v1/articles/${id}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw new ShareError("Cannot reach PolarRank. Check your connection.");
  });
  if (response.status !== 200) throw new ShareError(`PolarRank returned HTTP ${response.status}.`);
  const body = await response.json().catch(() => {
    throw new ShareError("Invalid JSON from PolarRank.");
  });
  const article = body?.data?.article;
  if (
    body?.ok !== true ||
    article?.id !== id ||
    typeof article.site_id !== "string" ||
    !uuid.test(article.site_id) ||
    typeof article.title !== "string"
  ) {
    throw new ShareError("PolarRank did not return the requested article with a valid site and title.");
  }

  // Opening the editor for a queued draft can start its generation job.
  if (article.status === "queued" || article.status === "generating") {
    throw new ShareError("Wait for PolarRank to finish writing this article.");
  }
  const title = article.title.replace(/[\p{Cc}\p{Bidi_Control}\s]+/gu, " ").trim();
  if (!title) throw new ShareError("The article has no title yet.");
  if (/rp_live_|basecamp(?:api)?\.com\/\d+\/integrations\//i.test(title) || (room && title.includes(room.token))) {
    throw new ShareError("The article title may contain a credential. Edit it before sharing.");
  }
  const link = `https://polarrank.ai/app/s/${article.site_id}/articles/${id}`;
  if (!send) {
    const destination = room
      ? `Account ${room.account}, project ${room.project}, chat ${room.chat}`
      : "No Campfire configured";
    return `Preview only (${destination})\nArticle title: ${title}\nReview in PolarRank: ${link}`;
  }

  const content = `<strong>Article title</strong> “${escapeHtml(title)}”<br><a href="${link}">Review in PolarRank</a>`;
  // A failed response can still mean the post arrived. Never retry automatically.
  const post = await request(url, {
    method: "POST",
    headers: {
      "User-Agent": "PolarRank for Basecamp (https://polarrank.ai)",
      "Content-Type": "application/json; charset=utf-8",
      Accept: "application/json",
    },
    body: JSON.stringify({ content }),
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw new ShareError("Delivery unknown. Check Campfire before retrying.");
  });
  if (post.status !== 201) {
    throw new ShareError(`Basecamp returned HTTP ${post.status}. Check Campfire before retrying.`);
  }
  return "Sent one review link to Campfire.";
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    console.log(await share(process.argv.slice(2), process.env));
  } catch (error) {
    // A native network or parser error can contain the secret URL or private response data.
    console.error(error instanceof ShareError ? error.message : "Could not share the article.");
    process.exitCode = 1;
  }
}
