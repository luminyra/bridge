import { createServer, type IncomingHttpHeaders, type IncomingMessage, type RequestListener, type Server as HTTPServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { TestContext } from "node:test";

import { Client, StreamableHTTPClientTransport, type Tool } from "@modelcontextprotocol/client";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { type CallToolResult, createMcpHandler, ProtocolError, Server } from "@modelcontextprotocol/server";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

import type { OperatorConfig } from "../../deploy/operator-config.js";
import { settingsOf } from "../src/config.ts";
import { createDeckMCP } from "../src/server.ts";
import type { Limits } from "../src/upstream.ts";

export async function listen(t: TestContext, server: HTTPServer): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  }));
  return "127.0.0.1:" + (server.address() as AddressInfo).port;
}

// A ward that publishes its keys and signs tokens with them.
export async function fakeWard(t: TestContext) {
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const keys = { keys: [{ ...await exportJWK(publicKey), kid: "k1", alg: "ES256" }] };
  const state = { down: false, asked: [] as string[] };
  const at = await listen(t, createServer((req, res) => {
    state.asked.push(req.url!);
    if (state.down) return void res.writeHead(503).end();
    if (req.url !== "/.well-known/jwks.json") return void res.writeHead(404).end();
    res.setHeader("Content-Type", "application/json").end(JSON.stringify(keys));
  }));
  const issuer = "http://" + at;
  const token = (claims: Record<string, unknown> = {}, { typ = "at+jwt", key = privateKey, expires = "5m" } = {}) =>
    new SignJWT({ iss: issuer, aud: "deck", sub: "user-1", preferred_username: "ada", email: "ada@example.com", roles: ["till.admin"], ...claims })
      .setProtectedHeader({ alg: "ES256", typ, kid: "k1" }).setIssuedAt().setExpirationTime(expires).sign(key);
  return { issuer, state, token };
}

export interface Seen {
  method: string;
  path: string;
  // The MCP method, and the tool and arguments of a call.
  rpc?: string;
  tool?: string;
  args?: unknown;
  headers: IncomingHttpHeaders;
}

export interface FakeTool extends Omit<Tool, "inputSchema"> {
  inputSchema?: Tool["inputSchema"];
  answer?: (args: Record<string, unknown>) => CallToolResult | Promise<CallToolResult>;
}

// A process with a /console/mcp as dock serves it, which keeps what it was
// asked. before may answer a request in its own way, or not at all.
export async function fakeService(t: TestContext, tools: FakeTool[], options: { who?: number; server?: (listener: RequestListener) => HTTPServer } = {}) {
  const service = {
    at: "",
    base: "",
    tools,
    who: options.who ?? 200,
    seen: [] as Seen[],
    before: undefined as undefined | ((seen: Seen, req: IncomingMessage, res: ServerResponse) => boolean),
    calls: () => service.seen.filter(({ rpc }) => rpc === "tools/call"),
    lists: () => service.seen.filter(({ rpc }) => rpc === "tools/list"),
  };
  const mcp = toNodeHandler(createMcpHandler(() => {
    const server = new Server({ name: "fake", version: "1" }, { capabilities: { tools: {} } });
    server.setRequestHandler("tools/list", () => ({ tools: service.tools.map((tool) => ({ inputSchema: { type: "object" as const }, ...tool, answer: undefined })) }));
    server.setRequestHandler("tools/call", ({ params }) => {
      const tool = service.tools.find(({ name }) => name === params.name);
      if (!tool) throw new ProtocolError(-32602, "unknown tool");
      return tool.answer?.(params.arguments ?? {}) ?? { content: [{ type: "text", text: "done" }] };
    });
    return server;
  }));
  const listener: RequestListener = async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    const body = text ? JSON.parse(text) : undefined;
    const seen: Seen = { method: req.method!, path: req.url!, rpc: body?.method, tool: body?.params?.name, args: body?.params?.arguments, headers: req.headers };
    service.seen.push(seen);
    if (service.before?.(seen, req, res)) return;
    if (req.url?.endsWith("/console/mcp")) return void await mcp(req, res, body);
    if (service.who !== 200) return void res.writeHead(service.who).end(JSON.stringify({ error: { code: "forbidden", message: "needs till.viewer" } }));
    res.end("{}");
  };
  const server = options.server?.(listener) ?? createServer(listener);
  service.at = await listen(t, server);
  service.base = (options.server ? "https://" : "http://") + service.at;
  return service;
}

export const limits: Limits = { listMs: 400, callMs: 400 };

// deck-mcp over the configuration, with what it logs.
export async function startDeck(t: TestContext, issuer: string, services: OperatorConfig["services"], extra: Partial<OperatorConfig> = {}, within = limits) {
  const logged: string[] = [];
  // Bound before the public URL is known, which names the port.
  const reserve = createServer();
  await new Promise<void>((resolve) => reserve.listen(0, "127.0.0.1", resolve));
  const { port } = reserve.address() as AddressInfo;
  await new Promise((resolve) => reserve.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const settings = settingsOf({ issuer, client_id: "deck", mcp: { upstream: origin, public_url: origin + "/mcp" }, services, ...extra });
  const { server, close } = createDeckMCP({ settings, version: "1.2.3", limits: within, log: (msg, fields) => logged.push(JSON.stringify({ msg, ...fields })) });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  t.after(close);

  // connect returns a client that is signed in with the token, and call,
  // which returns what a tool answers, parsed when it is JSON.
  async function connect(token: string, { path = "/mcp", modern = false, headers = {} }: { path?: string; modern?: boolean; headers?: Record<string, string> } = {}) {
    const client = new Client({ name: "test-client", version: "9" }, { versionNegotiation: { mode: modern ? { pin: "2026-07-28" } : "legacy" } });
    await client.connect(new StreamableHTTPClientTransport(new URL(origin + path), { requestInit: { headers: { Authorization: "Bearer " + token, "User-Agent": "claude-code/2.1 (cli)", ...headers } } }));
    t.after(() => client.close());
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const result = await client.callTool({ name, arguments: args });
      const text = result.content[0]?.type === "text" ? result.content[0].text : "";
      let value: any = text;
      try {
        value = JSON.parse(text);
      } catch { /* a sentence */ }
      return { result, text, value, isError: result.isError === true };
    };
    return { client, call };
  }
  return { origin, logged, connect };
}
