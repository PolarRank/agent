#!/usr/bin/env node
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const key = process.env.POLARRANK_API_KEY;
if (!key?.startsWith("rp_live_")) {
  console.error("Set POLARRANK_API_KEY using https://polarrank.ai/app/settings");
  process.exit(1);
}

// Keep the original REST command stable. This command discovers the authorized
// tools from the hosted server, including its schemas and confirmation hints.
const identity = { name: "polarrank-hosted", version: "1.0.0" };
const remote = new Client(identity);
const local = new Server(identity, { capabilities: { tools: {} } });
const transport = new StreamableHTTPClientTransport(new URL("https://polarrank.ai/api/mcp"), {
  requestInit: { headers: { Authorization: `Bearer ${key}` }, redirect: "error" }
});
local.setRequestHandler(ListToolsRequestSchema, ({ params }) => remote.listTools(params));
local.setRequestHandler(CallToolRequestSchema, ({ params }, { signal }) =>
  remote.callTool(params, undefined, { signal, timeout: 180000 }));
local.onclose = () => void remote.close();
try {
  await remote.connect(transport);
  await local.connect(new StdioServerTransport());
} catch (error) {
  console.error("Polar Rank MCP connection failed. Check the API key and network.", error.code ?? "");
  await remote.close();
  process.exitCode = 1;
}
