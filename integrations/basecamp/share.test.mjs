import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { share } from "./share.mjs";

const id = "b7d1e2f3-4a5b-4c6d-8e9f-0a1b2c3d4e5f";
const site = "3c9e7b1a-5d2f-4e8a-b6c4-0f1e2d3c4b5a";
const link = `https://polarrank.ai/app/s/${site}/articles/${id}`;
const key = "rp_live_fixture";
const token = "fixture_chat-bot";
const url = `https://3.basecampapi.com/12/integrations/${token}/buckets/34/chats/56/lines`;
const env = { POLARRANK_API_KEY: key, BASECAMP_LINES_URL: url };
const send = [id, "--send"];
const secrets = /rp_live_fixture|fixture_chat-bot|private error/;

function article(overrides = {}) {
  return Response.json({
    ok: true,
    data: {
      article: { id, site_id: site, title: "Guide to invoicing", status: "review", ...overrides },
      publications: [{ url: "https://untrusted.example/", error: "private error" }],
    },
  });
}

function mockRequests(...replies) {
  const calls = [];
  async function request(url, options) {
    calls.push({ url, ...options });
    const reply = replies.shift();
    if (reply instanceof Error) throw reply;
    return reply;
  }
  return { request, calls };
}

test("preview uses one metadata GET from the OpenAPI spec, even with a configured chatbot", async () => {
  const spec = JSON.parse(readFileSync(new URL("../../openapi.json", import.meta.url), "utf8"));
  const path = "/articles/{article_id}";
  assert.equal(spec.paths[path].get.operationId, "getArticle");
  for (const settings of [env, { POLARRANK_API_KEY: key }]) {
    const { request, calls } = mockRequests(article());
    const text = await share([id.toUpperCase()], settings, request);
    assert.match(text, /Preview only/);
    assert.ok(text.includes("Guide to invoicing") && text.includes(link));
    assert.ok(text.includes(settings === env ? "Account 12, project 34, chat 56" : "No Campfire configured"));
    assert.doesNotMatch(text, secrets);
    assert.equal(calls.length, 1);
    const [read] = calls;
    assert.equal(read.method, "GET");
    assert.equal(read.url, spec.servers[0].url + path.replace("{article_id}", id));
    assert.equal(read.headers.Authorization, `Bearer ${key}`);
    assert.equal(read.redirect, "error");
    assert.equal(read.body, undefined);
    assert.ok(!JSON.stringify(read).includes(token));
  }
});

test("explicit send posts just the escaped title and fixed review link, with no bearer header", async () => {
  for (const lines of [url, url + ".json", url.replace("basecampapi.com", "basecamp.com")]) {
    const title = 'One & <img src="x">\nTwo\u001b\u202eThree\'s';
    const { request, calls } = mockRequests(article({ title }), new Response(null, { status: 201 }));
    const text = await share(send, { ...env, BASECAMP_LINES_URL: lines }, request);
    assert.equal(text, "Sent one review link to Campfire.");
    assert.deepEqual(
      calls.map((c) => c.method),
      ["GET", "POST"],
    );
    const post = calls[1];
    assert.equal(post.url, lines);
    assert.equal(post.redirect, "error");
    assert.equal(post.headers["Content-Type"], "application/json; charset=utf-8");
    assert.match(post.headers["User-Agent"], /PolarRank for Basecamp .*https:\/\/polarrank\.ai/);
    assert.equal(new Headers(post.headers).has("Authorization"), false);
    assert.ok(!JSON.stringify(post).includes(key));
    assert.deepEqual(JSON.parse(post.body), {
      content: `<strong>Article title</strong> “One &amp; &lt;img src=&quot;x&quot;&gt; Two Three&#39;s”<br><a href="${link}">Review in PolarRank</a>`,
    });
  }
});

test("invalid commands or credentials never make a request", async () => {
  const { request, calls } = mockRequests();
  for (const args of [[], [url], ["../" + id], [id, "--send=true"], [...send, "again"], ["--send", id]]) {
    await assert.rejects(share(args, env, request), /^Error: Usage:/);
  }
  for (const invalid of ["", key + "\r\n", url]) {
    await assert.rejects(share(send, { ...env, POLARRANK_API_KEY: invalid }, request), /POLARRANK_API_KEY/);
  }
  for (const invalid of [
    undefined,
    "",
    "https://hooks.example/",
    url.replace("https:", "http:"),
    url.replace("//3", "//user@3"),
    url.replace(".com/", ".com.example/"),
    url.replace(".com/", ".com:8443/"),
    url.replace(token, key),
    url.replace("/12/", "/../12/"),
    url.replace(token, "%2e%2e"),
    url.replace("buckets/34/", ""),
    url.replace("56", "not-an-id"),
    url + "?reply_token=x",
    url + "#fragment",
    url + "/extra",
    url + "\n",
  ]) {
    await assert.rejects(share(send, { ...env, BASECAMP_LINES_URL: invalid }, request), /BASECAMP_LINES_URL/);
  }
  assert.equal(calls.length, 0);
});

test("malformed, mismatched, unfinished or sensitive articles stop before the POST", async () => {
  for (const response of [
    new Response("private error"),
    Response.json({ ok: false, error: key }),
    Response.json({ ok: true }),
    article({ id: site }),
    article({ site_id: [site] }),
    article({ site_id: "../admin" }),
    article({ title: 12 }),
    article({ status: "queued" }),
    article({ status: "generating" }),
    article({ title: "\n\u001b" }),
    article({ title: key }),
    article({ title: url }),
    article({ title: token }),
  ]) {
    const { request, calls } = mockRequests(response);
    await assert.rejects(share(send, env, request), (error) => {
      assert.ok(error instanceof Error);
      assert.doesNotMatch(error.message, secrets);
      return true;
    });
    assert.equal(calls.length, 1);
  }
});

test("network errors, redirects and unexpected statuses do not leak response details or retry", async () => {
  for (const status of [0, 200, 302, 401, 404, 429, 500]) {
    for (const posting of [true, false]) {
      if (!posting && status === 200) continue;
      const privateError = `private error ${url} ${key}`;
      const failure = status ? new Response(privateError, { status }) : new Error(privateError);
      const { request, calls } = mockRequests(...(posting ? [article(), failure] : [failure]));
      await assert.rejects(share(send, env, request), (error) => {
        assert.ok(error instanceof Error);
        assert.doesNotMatch(error.message, secrets);
        if (status) assert.ok(error.message.includes(`HTTP ${status}`));
        if (posting) assert.match(error.message, /Check Campfire before retrying/);
        return true;
      });
      assert.equal(calls.length, posting ? 2 : 1);
    }
  }
});

test("actual command exits nonzero and keeps thrown URLs out of stdout and stderr", () => {
  const file = fileURLToPath(new URL("./share.mjs", import.meta.url));
  const mock = "globalThis.fetch = async () => { throw new Error(process.env.BASECAMP_LINES_URL); };";
  const result = spawnSync(
    process.execPath,
    ["--import", "data:text/javascript," + encodeURIComponent(mock), file, ...send],
    {
      env,
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /Cannot reach PolarRank/);
  assert.doesNotMatch(result.stderr, secrets);
});
