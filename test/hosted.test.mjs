import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("hosted command rejects missing credentials before opening a connection", () => {
  const result = spawnSync(process.execPath, ["mcp-server/src/hosted.mjs"], {
    env: { POLARRANK_API_KEY: "" }, encoding: "utf8"
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Set POLARRANK_API_KEY/);
  assert.equal(result.stdout, "");
});

test("hosted command forwards authorized schemas, annotations and tool results", () => {
  const mock = `
    globalThis.fetch = async (url, options) => {
      if (String(url) !== "https://polarrank.ai/api/mcp" ||
          new Headers(options.headers).get("Authorization") !== "Bearer rp_live_fixture" ||
          options.redirect !== "error") throw Error("Unexpected request");
      if (options.method === "GET") return new Response(null, {status:405});
      const {method, id, params} = JSON.parse(options.body);
      if (method === "notifications/initialized") return new Response(null, {status:202});
      let result;
      if (method === "initialize") result = {protocolVersion:params.protocolVersion,
        capabilities:{tools:{}},serverInfo:{name:"fixture",version:"1"}};
      if (method === "tools/list") result = {tools:[{name:"get_backlink_gaps",
        annotations:{readOnlyHint:true}, inputSchema:{type:"object",required:["site_id"]}}]};
      if (method === "tools/call" && params.name === "get_backlink_gaps")
        result = {content:[{type:"text",text:params.arguments.site_id}]};
      if (!result) throw Error("Unexpected method");
      return Response.json({jsonrpc:"2.0",id,result});
    };
  `;
  const client = `
    import { Client } from "@modelcontextprotocol/sdk/client/index.js";
    import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
    const client = new Client({name:"test",version:"1"});
    await client.connect(new StdioClientTransport({command:process.execPath,
      args:["--import", "data:text/javascript," + encodeURIComponent(${JSON.stringify(mock)}),"src/hosted.mjs"],
      env:{POLARRANK_API_KEY:"rp_live_fixture"}}));
    try {
      const {tools} = await client.listTools();
      const reply = await client.callTool({name:tools[0].name, arguments:{site_id:"example"}});
      console.log(JSON.stringify([tools, reply.content]));
    } finally { await client.close(); }
  `;
  const run = spawnSync(process.execPath, ["--input-type=module","-e",client],
    {cwd:"mcp-server", encoding:"utf8", timeout:15000});
  assert.equal(run.status, 0, run.stderr);
  const [[tool], [reply]] = JSON.parse(run.stdout);
  assert.deepEqual(tool.inputSchema.required, ["site_id"]);
  assert.equal(tool.annotations.readOnlyHint, true);
  assert.equal(reply.text, "example");
});
