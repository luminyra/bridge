// Proves the MCP endpoint against the platform itself: Deck's nginx, deck-mcp,
// and real ward, bell, till, mast, murmur, coffer, quay and fleet, built from
// the repositories beside this one, with PostgreSQL. A client that knows nothing
// but the address of /mcp signs an operator in and works in all of them, and the
// databases show what came of it. Payments are till's simulated ones.
//
// It needs Docker, Go and OpenSSL, and takes the names of the two images:
//
//	docker build -t deck . && docker build --target mcp -t deck-mcp .
//	DECK_IMAGE=deck DECK_MCP_IMAGE=deck-mcp pnpm test:platform
//
// Everything runs in containers on a network of their own, without a fixed port,
// and is removed at the end. PLATFORM names another directory of repositories.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";

import { Client, type FetchLike, type OAuthClientProvider, type OAuthDiscoveryState, StreamableHTTPClientTransport, UnauthorizedError } from "@modelcontextprotocol/client";
import { Agent, buildConnector, fetch as undici } from "undici";

const { DECK_IMAGE = "deck", DECK_MCP_IMAGE = "deck-mcp" } = process.env;
const platform = resolve(process.env.PLATFORM || join(import.meta.dirname, "../.."));
const services = ["ward", "bell", "till", "mast", "murmur", "coffer", "quay", "fleet"];
const databases = services.filter((name) => name !== "fleet");

const id = `deck-platform-${randomBytes(4).toString("hex")}`;
const dir = mkdtempSync(join(tmpdir(), id));
// Where browsers and services find ward and Deck. Some services take ward by
// HTTPS alone, so it has a proxy before it, with a certificate made here.
const issuer = "https://ward.localhost";
const deck = "http://deck.localhost";
const endpoint = deck + "/mcp";
const consoleApp = "77617264-0000-8000-8000-636f6e736f6c";
const secret = () => randomBytes(32).toString("base64");
const adminToken = randomBytes(32).toString("hex");

const execute = promisify(execFile);
const run = async (command: string, args: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}) =>
  (await execute(command, args, { maxBuffer: 64 * 1024 * 1024, ...options })).stdout.trim();
const docker = (...args: string[]) => run("docker", args);

// A published port of a container goes by the container's own name and port.
const published = new Map<string, number>();
async function publish(name: string, host: string, port: number) {
  const at = await docker("port", `${id}-${name}`, String(port)).catch(async () => assert.fail(`${name} has ended:\n${await logs(name)}`));
  published.set(`${host}:${port}`, Number(at.split("\n")[0].split(":").at(-1)));
}
let connect: buildConnector.connector;
const network = new Agent({
  connect: (options, done) => {
    connect ??= buildConnector({ ca: readFileSync(join(dir, "ca.pem")) });
    const port = published.get(`${options.hostname}:${options.port || (options.protocol === "https:" ? 443 : 80)}`);
    if (!port) return done(new Error(`nothing is published as ${options.hostname}:${options.port}`), null);
    connect({ ...options, servername: options.hostname, hostname: "127.0.0.1", port: String(port) }, done);
  },
});
const get = (url: string | URL, init: Record<string, unknown> = {}) => undici(url, { ...init, dispatcher: network }) as unknown as Promise<Response>;

// start runs a container that others reach as host.
async function start(name: string, host: string, port: number, options: string[], image: string, ...command: string[]) {
  await docker("run", "-d", "--name", `${id}-${name}`, "--network", id, "--network-alias", host, "-p", `127.0.0.1::${port}`, ...options, image, ...command);
  await publish(name, host, port);
}

async function ready(what: string, url: string) {
  let last: unknown;
  for (let tries = 0; tries < 120; tries++) {
    try {
      const response = await get(url);
      await response.arrayBuffer();
      if (response.status < 500) return;
      last = response.status;
    } catch (error) {
      last = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`${what} is not ready: ${last}\n${await logs(what)}`);
}
const logs = async (name: string) => {
  const { stdout, stderr } = await execute("docker", ["logs", `${id}-${name}`], { maxBuffer: 64 * 1024 * 1024 });
  return stdout + stderr;
};

const sql = (database: string, query: string) => docker("exec", `${id}-postgres`, "psql", "-U", "postgres", "-d", database, "-v", "ON_ERROR_STOP=1", "-At", "-c", query);

const database = (name: string) => `postgres://postgres:postgres@postgres:5432/${name}?sslmode=disable`;
const auth = `[auth]\nissuer = "${issuer}"\njwks = { allow_http = true }\n`;
const listen = '[http]\naddr = ":8080"\n[grpc]\naddr = ":9090"\n[internal]\naddr = ":9100"\n';

function configure(name: string, text: string) {
  writeFileSync(join(dir, name), text);
}

const mounts = ["-v", `${dir}:/srv:ro`, "-e", "SSL_CERT_FILE=/srv/ca.pem"];
const binary = async (name: string, options: string[], ...args: string[]) =>
  start(name, name, 8080, [...mounts, ...options], "node:24-alpine", `/srv/bin/${name}`, ...args);

const keys = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "pem" });
const ward = (coffer?: string) => `issuer = "${issuer}"
admin_token = "${adminToken}"
${listen}[database]
url = "${database("ward")}"
[smtp]
addr = "127.0.0.1:1025"
security = "none"
from = "Ward <no-reply@example.test>"
[factors]
encryption_keys = "1:${secret()}"
[authz]
enabled = true
[tokens]
access_ttl = "1m"
signing_keys = '''
${keys}'''
[rate_limits]
client_registrations = "100/1h burst=100"
[[mcp.resources]]
url = "${endpoint}"
${coffer ? `[[mcp.resources]]\nurl = "${endpoint}/coffer"\napp = "${coffer}"\n` : ""}`;

// asAdmin calls ward's API as its deployer, to set the stage.
async function asAdmin(path: string, body: unknown, app?: string) {
  const response = await get(issuer + path, { method: "POST", headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json", ...(app && { "X-Ward-For-App": app }) }, body: JSON.stringify(body) });
  const text = await response.text();
  assert.equal(response.status, 200, `${path}: ${text}`);
  return JSON.parse(text);
}

// Browser follows redirects and posts the forms of ward's pages, with cookies.
class Browser {
  readonly #cookies = new Map<string, string>();

  async send(url: string, form?: Record<string, string>): Promise<{ url: string; status: number; location?: string; text: string }> {
    const at = new URL(url);
    const response = await get(url, {
      method: form ? "POST" : "GET", redirect: "manual",
      headers: {
        Cookie: [...this.#cookies].map((pair) => pair.join("=")).join("; "), "Accept-Language": "en",
        ...(form && { Origin: at.origin, "Content-Type": "application/x-www-form-urlencoded" }),
      },
      ...(form && { body: new URLSearchParams(form).toString() }),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [name, value] = cookie.split(";")[0].split("=", 2);
      if (/max-age=0/i.test(cookie)) this.#cookies.delete(name);
      else this.#cookies.set(name, value);
    }
    const location = response.headers.get("location");
    return { url, status: response.status, text: await response.text(), ...(location && { location: new URL(location, url).href }) };
  }

  // open goes where the redirects lead, up to the client's own address.
  async open(url: string) {
    let page = await this.send(url);
    while (page.location?.startsWith(issuer)) page = await this.send(page.location);
    return page;
  }

  // submit posts the page's form as it stands, with these fields.
  async submit(page: { url: string; text: string }, fields: Record<string, string>) {
    const found = /<form method="post" action="([^"]*)" id="main">([\s\S]*?)<\/form>/.exec(page.text);
    assert.ok(found, page.text);
    const hidden = [...found[2].matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)"/g)].map(([, name, value]) => [name, unescape(value)]);
    let next = await this.send(new URL(unescape(found[1]), page.url).href, { ...Object.fromEntries(hidden), ...fields });
    while (next.location?.startsWith(issuer)) next = await this.send(next.location);
    return next;
  }
}
const unescape = (text: string) => text.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

type Answer = { text: string; value: any; isError: boolean };

// Assistant is an MCP client as Claude Code is one: the official SDK, which
// finds ward, registers and refreshes by itself, and a person at a browser.
class Assistant implements OAuthClientProvider {
  readonly redirectUrl = "http://localhost:3118/callback";
  readonly clientMetadata = { client_name: "Platform test", redirect_uris: [this.redirectUrl], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" };
  readonly asked: string[] = [];
  registered?: { client_id: string };
  granted?: Awaited<ReturnType<OAuthClientProvider["tokens"]>>;
  client!: Client;
  #verifier = "";
  #found?: OAuthDiscoveryState;
  #leads?: URL;
  readonly #at: string;

  constructor(at = endpoint) {
    this.#at = at;
  }

  clientInformation() { return this.registered; }
  saveClientInformation(information: { client_id: string }) { this.registered = information; }
  tokens() { return this.granted; }
  saveTokens(tokens: NonNullable<Assistant["granted"]>) { this.granted = tokens; }
  redirectToAuthorization(url: URL) { this.#leads = url; }
  saveCodeVerifier(verifier: string) { this.#verifier = verifier; }
  codeVerifier() { return this.#verifier; }
  saveDiscoveryState(found: OAuthDiscoveryState) { this.#found = found; }
  discoveryState() { return this.#found; }

  readonly #fetch: FetchLike = async (url, init) => {
    const response = await get(url, init as Record<string, unknown>);
    this.asked.push(`${init?.method ?? "GET"} ${String(url).split("?")[0]} ${response.status}`);
    return response;
  };

  #transport() {
    return new StreamableHTTPClientTransport(new URL(this.#at), { authProvider: this, fetch: this.#fetch, requestInit: { headers: { "User-Agent": "platform-test/1" } } });
  }

  // signIn connects, which the endpoint refuses, sends the person to where it
  // leads, and connects again with what they bring back.
  async signIn(person: (url: string) => Promise<string>) {
    const first = this.#transport();
    await assert.rejects(new Client({ name: "platform-test", version: "1" }).connect(first), UnauthorizedError);
    assert.ok(this.#leads);
    const back = new URL(await person(this.#leads.href));
    assert.equal(back.origin + back.pathname, this.redirectUrl);
    assert.ok(back.searchParams.has("code"), back.href);
    await first.finishAuth(back.searchParams);
    await this.connect();
  }

  async connect() {
    await this.client?.close();
    this.client = new Client({ name: "platform-test", version: "1" });
    await this.client.connect(this.#transport());
  }

  get claims(): Record<string, any> {
    return JSON.parse(Buffer.from(this.granted!.access_token.split(".")[1], "base64url").toString());
  }

  async call(name: string, args: Record<string, unknown> = {}): Promise<Answer> {
    const result = await this.client.callTool({ name, arguments: args });
    const text = result.content.map((block) => block.type === "text" ? block.text : "").join("\n");
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch { /* a sentence */ }
    return { text, value, isError: result.isError === true };
  }

  // read and write run an operation that must work, and return its answer.
  async read(operation: string, args: Record<string, unknown> = {}) { return this.#ok(operation, await this.call("read", { operation, arguments: args })); }
  async write(operation: string, args: Record<string, unknown> = {}) { return this.#ok(operation, await this.call("write", { operation, arguments: args })); }
  #ok(operation: string, answer: Answer) {
    assert.ok(!answer.isError, `${operation}: ${answer.text}`);
    return answer.value;
  }

  async refused(kind: "read" | "write", operation: string, args: Record<string, unknown>, why: RegExp) {
    const answer = await this.call(kind, { operation, arguments: args });
    assert.ok(answer.isError, `${operation}: ${answer.text}`);
    assert.match(answer.text, why, operation);
  }
}

const passwords = { root: "correct horse battery staple", vera: "a viewer's own password" };
// signOn has somebody sign in at ward's page, if it asks, and allow the client.
function signOn(browser: Browser, username: string, password: string, { organization, check }: { organization?: string; check?: (page: string) => void } = {}) {
  return async (url: string) => {
    let page = await browser.open(url);
    if (page.text.includes('name="password"')) page = await browser.submit(page, { identifier: username, password, action: "password" });
    assert.match(page.text, /Platform test/, page.text);
    check?.(page.text);
    page = await browser.submit(page, { action: "allow", ...(organization !== undefined && { organization }) });
    assert.ok(page.location, page.text);
    return page.location;
  };
}

const state = { shop: "", coffer: "", root: "", temporary: "" };
const secrets: string[] = [];
const rootBrowser = new Browser();
const root = new Assistant();

before(async () => {
  // As the services' own images are built.
  await Promise.all(services.map((name) => run("go", ["build", "-trimpath", "-buildvcs=false", "-o", join(dir, "bin", name), `./cmd/${name}`], { cwd: join(platform, name), env: { ...process.env, CGO_ENABLED: "0" } })));
  await run("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2", "-subj", "/CN=ward.localhost", "-addext", "subjectAltName=DNS:ward.localhost", "-keyout", join(dir, "key.pem"), "-out", join(dir, "ca.pem")]);
  await docker("network", "create", id);
  await docker("run", "-d", "--name", `${id}-postgres`, "--network", id, "--network-alias", "postgres", "-e", "POSTGRES_PASSWORD=postgres", "postgres:18-alpine");
  for (let tries = 0; ; tries++) {
    // Over TCP, which the server that runs the init scripts does not serve.
    if (await docker("exec", `${id}-postgres`, "pg_isready", "-h", "127.0.0.1").then(() => true, () => false)) break;
    assert.ok(tries < 120, "PostgreSQL is not ready");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  for (const name of databases) await sql("postgres", `CREATE DATABASE ${name}`);

  configure("ward.toml", ward());
  const bootstrapped = await docker("run", "--rm", "--network", id, "-v", `${dir}:/srv:ro`, "node:24-alpine", "/srv/bin/ward", "bootstrap", "-config", "/srv/ward.toml", "-console", "http://localhost", "-admin", "root");
  state.temporary = /(\S+)\s+\(temporary/.exec(bootstrapped)?.[1] ?? "";
  assert.ok(state.temporary, "ward made no password");
  await binary("ward", [], "-config", "/srv/ward.toml");
  await start("front", "ward.localhost", 443, mounts, "node:24-alpine", "node", "-e", proxy(`require("node:https").createServer({ key: fs.readFileSync("/srv/key.pem"), cert: fs.readFileSync("/srv/ca.pem") }`, 443, `host: "ward", port: 8080`));
  await ready("ward", issuer + "/.well-known/jwks.json");
  // coffer's managers sign in to an app of its own, whose users are the same.
  state.coffer = (await asAdmin("/v1/apps", { name: "Machines", shareUsersWith: consoleApp })).appId;
  configure("ward.toml", ward(state.coffer));
  await docker("restart", `${id}-ward`);
  await publish("ward", "ward", 8080);
  await ready("ward", issuer + "/.well-known/jwks.json");

  configure("bell.toml", `${listen}[database]\nurl = "${database("bell")}"\n${auth}[secrets]\nkey = "${secret()}"\n[ward]\naddress = "ward:9090"\ninsecure = true\n[console]\napp = "${consoleApp}"\n`);
  configure("till.toml", listen.replace("[http]", '[http]\npublic_url = "https://till.example.com"') + `[database]\nurl = "${database("till")}"\n${auth}[secrets]\nkey = "${secret()}"\n[payments]\ncurrencies = ["cny", "usd"]\n[ward]\norigin = "${issuer}"\n[admin]\naddr = ":8081"\nconsole_app = "${consoleApp}"\n`);
  configure("mast.toml", `${listen}[database]\nurl = "${database("mast")}"\n${auth}console_app = "${consoleApp}"\n[secrets]\nkey = "${secret()}"\n[ward]\norigin = "${issuer}"\n`);
  configure("murmur.toml", `${listen}[database]\nurl = "${database("murmur")}"\n${auth}[secrets]\nkey = "${secret()}"\n[console]\napp = "${consoleApp}"\n`);
  configure("coffer.toml", `addr = ":8080"\nward_origin = "${issuer}"\nkeys = "1:${secret()}"\ndigest_key = "${secret()}"\n[database]\nurl = "${database("coffer")}"\n[internal]\naddr = ":9100"\n`);
  configure("quay.toml", `[http]\naddress = ":8080"\n[database]\nurl = "${database("quay")}"\n[ward]\nissuer = "${issuer}"\napp = "${consoleApp}"\njwks = { allow_http = true }\nviewer_roles = ["quay.viewer"]\neditor_roles = ["quay.editor"]\npublisher_roles = ["quay.publisher"]\n`);
  await Promise.all([
    ...["bell", "mast", "murmur", "coffer"].map((name) => binary(name, [], "-config", `/srv/${name}.toml`)),
    binary("till", ["-p", "127.0.0.1::8081"], "-config", "/srv/till.toml"),
    binary("quay", [], "control", "-config", "/srv/quay.toml"),
    // fleet listens on loopback alone. What stands before it on the same
    // machine passes the public name on, as a proxy does.
    start("fleet-proxy", "fleet", 8080, [...mounts, "--tmpfs", "/state:mode=0700", "--tmpfs", "/work", "-e", `FLEET_WARD_ISSUER=${issuer}`, "-e", `FLEET_WARD_APP=${consoleApp}`], "node:24-alpine", "sh", "-c",
      `node -e '${proxy('http.createServer({}', 8080, 'port: 8742')}' & exec /srv/bin/fleet -keel /bin/true -root /work -data /state -models anthropic/test`),
  ]);

  const upstreams = { ...Object.fromEntries(services.map((name) => [name, { upstream: `http://${name}:8080` }])), ward: { upstream: issuer }, till: { upstream: "http://till:8081" }, coffer: { upstream: "http://coffer:8080", client_id: state.coffer } };
  const fleet = { upstream: "http://fleet:8080" };
  configure("deck.json", JSON.stringify({ issuer, client_id: consoleApp, upstream_ca_file: "/etc/deck/ca.pem", mcp: { upstream: "http://deck-mcp:8090", public_url: endpoint }, services: { ...upstreams, crew: fleet, tide: fleet } }));
  const config = ["deck.json", "ca.pem"].flatMap((name) => ["-v", `${dir}/${name}:/etc/deck/${name}:ro`]);
  chmodSync(dir, 0o755);
  await start("deck-mcp", "deck-mcp", 8090, config, DECK_MCP_IMAGE);
  for (const name of ["bell", "till", "mast", "murmur", "coffer", "quay"]) await ready(name, `http://${name}:8080/`);
  await ready("fleet-proxy", "http://fleet:8080/readyz");
  await publish("till", "till", 8081);
  await ready("deck-mcp", "http://deck-mcp:8090/healthz");
  await start("deck", "deck.localhost", 80, config, DECK_IMAGE);
  await ready("deck", deck + "/config.json");
}, { timeout: 15 * 60_000 });

// proxy is the source of a proxy that passes the public name on, for node -e.
function proxy(server: string, port: number, to: string) {
  return `const fs = require("node:fs"), http = require("node:http"); ${server}, (q, r) => q.pipe(http.request({ ${to}, method: q.method, path: q.url, headers: q.headers }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); }).on("error", () => r.writeHead(502).end()))).listen(${port})`;
}

after(async () => {
  await root.client?.close().catch(() => {});
  await network.destroy();
  const left = (await docker("ps", "-aq", "--filter", `name=${id}`)).split("\n").filter(Boolean);
  if (left.length) await docker("rm", "-fv", ...left);
  await docker("network", "rm", id).catch(() => {});
  rmSync(dir, { recursive: true, force: true });
});

// audited checks that the service's audit has the action once, by the operator
// and by way of MCP.
const tables: Record<string, string> = { bell: "bell_audit", murmur: "murmur_audit", till: "wake_events", mast: "wake_events", coffer: "wake_events" };
async function audited(service: string, action: string, actor: string, times = 1) {
  const rows = (await sql(service, `SELECT actor_id || ' ' || user_agent FROM ${tables[service]} WHERE action = '${action}'`)).split("\n").filter(Boolean);
  assert.equal(rows.length, times, `${service} ${action}: ${rows.join("; ") || await sql(service, `SELECT action, actor_id, user_agent FROM ${tables[service]}`)}`);
  for (const row of rows) assert.match(row, new RegExp(`^${actor} mcp deck-mcp \\(platform-test`));
}
const count = async (service: string, from: string) => Number(await sql(service, `SELECT count(*) FROM ${from}`));

test("a client that knows the address alone signs the operator in", async () => {
  await root.signIn(async (url) => {
    let page = await rootBrowser.open(url);
    page = await rootBrowser.submit(page, { identifier: "root", password: state.temporary, action: "password" });
    page = await rootBrowser.submit(page, { password: passwords.root, repeat_password: passwords.root, action: "own_password" });
    return signOn(rootBrowser, "root", passwords.root, { check: (text) => assert.match(text, /localhost:3118/) })(page.url);
  });
  const asked = root.asked.filter((line, i) => root.asked.indexOf(line) === i);
  assert.deepEqual(asked.slice(0, 5), [
    `POST ${endpoint} 401`,
    `GET ${deck}/.well-known/oauth-protected-resource/mcp 200`,
    `GET ${issuer}/.well-known/oauth-authorization-server 200`,
    `POST ${issuer}/oauth2/register 201`,
    `POST ${issuer}/oauth2/token 200`,
  ]);
  state.root = root.claims.sub;
  assert.equal(root.claims.aud, consoleApp);

  const { account, services: found, separate_sign_in: apart } = (await root.call("whoami")).value;
  assert.deepEqual([account.id, account.username, account.roles], [state.root, "root", ["ward.admin"]]);
  // ward's own administrator has no role in the other services yet.
  for (const { service, available, reason } of found) {
    assert.equal(available, service === "ward", `${service}: ${reason}`);
    if (!available) assert.match(reason, /may not use it \(403\)/, service);
  }
  assert.deepEqual(apart.map((each: { service: string; endpoint: string }) => [each.service, each.endpoint]), [["coffer", endpoint + "/coffer"]]);
});

test("the operator sets the stage at ward, and the token is refreshed", async () => {
  state.shop = (await root.write("ward.create_app", { name: "Shop", closeSignUp: true })).appId;
  assert.equal(await sql("ward", `SELECT name FROM apps WHERE id = '${state.shop}'`), "Shop");
  await root.write("ward.set_roles", { appId: consoleApp, userId: state.root, roles: ["ward.admin", "bell.admin", "till.admin", "till.settings", "mast.publisher", "mast.settings", "murmur.admin", "murmur.settings", "quay.publisher", "fleet_admin"] });
  const vera = await root.write("ward.create_user", { appId: consoleApp, username: "vera", password: passwords.vera });
  await root.write("ward.set_roles", { appId: consoleApp, userId: vera.userId, roles: ["bell.viewer", "till.viewer", "mast.viewer", "murmur.viewer", "quay.viewer"] });
  // ward's record of it names who did it, and how.
  const key = await root.write("ward.create_secret_key", { appId: state.shop, readOnly: true });
  assert.equal(await sql("ward", `SELECT count(*) FROM app_events WHERE app_id = '${state.shop}' AND kind = 'read_only_key_created' AND user_id = '${state.root}' AND user_agent LIKE 'mcp deck-mcp (platform-test%'`), "1");
  secrets.push(key.secret);

  // The token says the roles that it was made with, until it is over. Then the
  // client gets another by itself, without anybody at a browser.
  const before = root.granted!;
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, root.claims.exp * 1000 - Date.now()) + 1_500));
  root.asked.length = 0;
  const { services: found } = (await root.call("whoami")).value;
  assert.deepEqual(root.asked.filter((line) => /401|token/.test(line)), [`POST ${endpoint} 401`, `POST ${issuer}/oauth2/token 200`]);
  assert.notEqual(root.granted!.refresh_token, before.refresh_token);
  assert.equal(root.claims.sub, state.root);
  for (const { service, available, operations, reason } of found) assert.ok(available && operations > 0, `${service}: ${reason}`);
});

test("search finds operations of all services in both languages", async () => {
  const first = async (query: string) => (await root.call("search", { query })).value.operations[0];
  for (const [query, operation, how] of [["退款", "till.refund_payment", "write"], ["refund a payment", "till.refund_payment", "write"], ["封禁用户", "ward.disable_user", "write"], ["publish the gateway's draft", "quay.publish_draft", "write"]]) {
    const found = await first(query);
    assert.deepEqual([found.operation, found.run_with], [operation, how], query);
    assert.equal(found.arguments.type, "object");
  }
  const all = (await root.call("search", { limit: 100 })).value;
  assert.ok(all.total > 250, String(all.total));
  // Fleet answers for three of Deck's services, and each has its own.
  for (const [service, operation] of [["crew", "crew.get_crew_snapshot"], ["tide", "tide.get_tide_snapshot"]]) assert.deepEqual((await root.call("search", { service })).value.operations.map((each: { operation: string }) => each.operation), [operation]);
});

test("bell, a proto API: an app, a key, and the key is gone", async () => {
  await root.write("bell.create_app", { appId: state.shop, defaultLocale: "zh-CN" });
  assert.equal((await root.read("bell.get_app", { appId: state.shop })).app.defaultLocale, "zh-CN");
  const { key, secret } = await root.write("bell.create_app_key", { appId: state.shop, name: "backend" });
  secrets.push(secret);
  assert.equal(await count("bell", `app_keys WHERE app_id = '${state.shop}' AND id = '${key.keyId}'`), 1);
  await root.refused("read", "bell.revoke_app_key", { appId: state.shop, keyId: key.keyId }, /not read-only/);
  await root.write("bell.revoke_app_key", { appId: state.shop, keyId: key.keyId });
  assert.equal(await count("bell", "app_keys"), 0);
  for (const action of ["app.create", "key.create", "key.revoke"]) await audited("bell", action, state.root);
});

test("till, a handwritten API: a simulated payment is refunded once", async () => {
  const rules = await root.read("till.get_rules");
  await root.write("till.save_rules", { revision: rules.revision, currencies: ["CNY", "USD"], reconcile_at: null, reconcile_days: null });
  await root.write("till.save_provider", { provider: "wechatpay", revision: 0, enabled: true, settings: { simulated: "true" } });
  assert.deepEqual((await root.read("till.get_me")).test_providers, ["wechatpay"]);
  await root.write("till.create_app", { id: state.shop });
  const { secret } = await root.write("till.create_app_key", { app: state.shop, name: "backend" });
  secrets.push(secret);

  // The app's backend takes a payment, and its customer pays at the cashier.
  const order = await get("http://till:8080/v1/payments", { method: "POST", headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" }, body: JSON.stringify({ customerId: "ada", purpose: "PURPOSE_ORDER", flow: "FLOW_WECHAT_NATIVE", amount: "3000", currency: "CNY", idempotencyKey: "order-1" }) });
  const payment = await order.json() as { id: string; redirectUrl: string };
  assert.equal(order.status, 200, JSON.stringify(payment));
  const paid = await get("http://till:8080" + new URL(payment.redirectUrl).pathname + "/pay", { method: "POST" });
  assert.equal(paid.status, 200, await paid.text());

  const read = () => root.read("till.get_payment", { id: payment.id });
  assert.equal((await read()).refundable, 3000);
  const refund = { id: payment.id, amount: 1200, reason: "damaged", idempotency_key: "refund-1" };
  const first = await root.write("till.refund_payment", refund);
  assert.equal(first.status, "succeeded");
  assert.equal((await root.write("till.refund_payment", refund)).id, first.id);
  await root.refused("write", "till.refund_payment", { ...refund, amount: 1 }, /TILL_IDEMPOTENCY_CONFLICT/);
  await root.refused("write", "till.refund_payment", { ...refund, amount: 9000, idempotency_key: "refund-2" }, /"code":"TILL_/);
  assert.equal((await read()).refundable, 1800);
  assert.equal(await sql("till", "SELECT string_agg(amount::text, ',') FROM refunds WHERE status = 'succeeded'"), "1200");
  await audited("till", "payment.refund", state.root);
});

test("mast and murmur: an app is made and deleted", async () => {
  for (const [service, made, deleted] of [["mast", "app.created", "app.deleted"], ["murmur", "app.create", "app.delete"]]) {
    await root.write(`${service}.create_app`, { appId: state.shop });
    assert.equal(await count(service, "apps"), 1, service);
    await root.write(`${service}.delete_app`, { appId: state.shop });
    assert.equal(await count(service, "apps"), 0, service);
    await root.refused("write", `${service}.delete_app`, { appId: state.shop }, /NOT_FOUND|not found/i);
    await audited(service, made, state.root);
    await audited(service, deleted, state.root);
  }
});

test("quay: a cluster goes into the draft and out to the gateways", async () => {
  const cluster = { kind: "cluster", name: "shop" };
  await root.write("quay.put_resource", { ...cluster, spec: { name: "shop", endpoints: [{ address: "127.0.0.1:9000" }] }, version: 0 });
  await root.refused("write", "quay.put_resource", { ...cluster, spec: { name: "shop", endpoints: [{ address: "127.0.0.1:9001" }] }, version: 0 }, /RESOURCE_EXISTS/);
  await root.write("quay.put_resource", { kind: "route", name: "shop", spec: { name: "shop", match: { hosts: ["shop.example.com"] }, cluster: "shop", plugins: { auth: { public: true } } }, version: 0 });
  const draft = await root.read("quay.get_draft");
  await root.write("quay.publish_draft", { message: "The shop", draft_sha256: draft.sha256 });
  assert.equal(await count("quay", "quay_revisions"), 1);
  for (const kind of ["route", "cluster"]) {
    const { version } = await root.read("quay.get_resource", { kind, name: "shop" });
    await root.write("quay.delete_resource", { kind, name: "shop", version });
  }
  assert.equal(await count("quay", "quay_resources WHERE name = 'shop'"), 0);
  const audit = (await sql("quay", "SELECT detail->>'via' FROM quay_audit")).split("\n");
  assert.ok(audit.length === 5 && audit.every((via) => via.startsWith("mcp deck-mcp (platform-test")), audit.join());
});

test("fleet, behind a proxy on its own machine: an agent is defined and deleted", async () => {
  const info = await root.read("fleet.get_info");
  assert.deepEqual(info.models, ["anthropic/test"]);
  const agent = await root.write("fleet.create_agent", { name: "Scout", model: "anthropic/test", workspace: "/work" });
  assert.equal((await root.read("fleet.list_agents", { limit: 10 })).total, 1);
  await root.write("fleet.delete_agent", { id: agent.id });
  assert.equal((await root.read("fleet.list_agents", { limit: 10 })).total, 0);
  const { items } = await root.read("fleet.list_audit", {});
  assert.deepEqual(items.map(({ action, actorId, client }: Record<string, string>) => [action, actorId, client.startsWith("mcp deck-mcp (platform-test")]), [["agent.delete", state.root, true], ["agent.create", state.root, true]]);
});

test("a viewer reads, and changes nothing", async () => {
  const vera = new Assistant();
  await vera.signIn(signOn(new Browser(), "vera", passwords.vera, { check: (text) => assert.match(text, /vera/) }));
  const { account, services: found } = (await vera.call("whoami")).value;
  assert.equal(account.username, "vera");
  const usable = (await vera.call("whoami")).value.services.filter((each: { available: boolean }) => each.available).map((each: { service: string }) => each.service);
  assert.deepEqual(usable, ["bell", "till", "mast", "murmur", "quay"], JSON.stringify(found));

  const [payment] = (await vera.read("till.list_payments")).payments;
  assert.equal(payment.amount, 3000);
  assert.equal((await vera.read("bell.get_app", { appId: state.shop })).app.appId, state.shop);
  const refunds = await count("till", "refunds");
  await vera.refused("write", "till.refund_payment", { id: payment.id, amount: 1, reason: "mine", idempotency_key: "vera-1" }, /TILL_ADMIN_REQUIRED/);
  await vera.refused("write", "bell.create_app_key", { appId: state.shop, name: "mine" }, /role|FORBIDDEN|PERMISSION/i);
  await vera.refused("write", "mast.create_app", { appId: state.shop }, /MAST_NO_SETTINGS_ROLE/);
  await vera.refused("write", "murmur.create_app", { appId: state.shop }, /MURMUR_FORBIDDEN/);
  await vera.refused("write", "quay.put_resource", { kind: "cluster", name: "mine", spec: { endpoints: [{ address: "127.0.0.1:9000" }] }, version: 0 }, /ROLE_REQUIRED/);
  await vera.refused("write", "ward.create_app", { name: "Mine" }, /./);
  await vera.refused("read", "fleet.list_agents", { limit: 1 }, /403/);
  assert.deepEqual([await count("till", "refunds"), await count("bell", "app_keys"), await count("mast", "apps"), await count("murmur", "apps"), await count("quay", "quay_resources"), await count("ward", "apps WHERE name = 'Mine'")], [refunds, 0, 0, 0, 0, 0]);

  // Ended from the list of sessions, the client is out at once, and its refresh
  // token is no way back.
  const { sessions } = await vera.read("ward.list_my_sessions");
  const own = sessions.find((each: { current?: boolean }) => each.current);
  assert.equal(own.device.name, "Platform test");
  await vera.write("ward.revoke_my_session", { sessionId: own.sessionId });
  await vera.refused("read", "ward.get_my_profile", {}, /401/);
  const again = await get(issuer + "/oauth2/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "refresh_token", client_id: vera.registered!.client_id, refresh_token: vera.granted!.refresh_token! }).toString() });
  assert.deepEqual([again.status, (await again.json() as { error: string }).error], [400, "invalid_grant"]);
  secrets.push(vera.granted!.access_token, vera.granted!.refresh_token!);
  await vera.client.close();
});

test("coffer has its own sign-in, for the organization that the manager picks", async () => {
  const acme = (await root.write("ward.create_organization", { appId: state.coffer, name: "Acme" })).organizationId;
  await root.write("ward.set_member", { appId: state.coffer, organizationId: acme, userId: state.root, roles: ["credential_admin"] });

  // Another endpoint takes neither the token nor the app of Deck.
  const refused = await get(endpoint + "/coffer", { method: "POST", headers: { Authorization: `Bearer ${root.granted!.access_token}` } });
  assert.equal(refused.status, 401);
  assert.match(refused.headers.get("www-authenticate") ?? "", /oauth-protected-resource\/mcp\/coffer"/);

  const manager = new Assistant(endpoint + "/coffer");
  const token = randomBytes(20).toString("hex");
  await manager.signIn(signOn(rootBrowser, "root", passwords.root, { organization: acme, check: (text) => assert.match(text, /selected>Acme</) }));
  assert.deepEqual([manager.claims.aud, manager.claims.org_id, manager.claims.org_roles], [state.coffer, acme, ["credential_admin"]]);
  const made = await manager.write("coffer.register_credential", { name: "deploys", provider: "github", kind: "token", secret: token, idempotency_key: "deploys-1" });
  assert.deepEqual((await manager.read("coffer.list_credentials")).items.map((each: { id: string }) => each.id), [made.id]);
  assert.equal(await count("coffer", "credentials WHERE name = 'deploys'"), 1);
  await audited("coffer", "credential.register", state.root);
  await manager.client.close();

  // Signed in again for nobody but oneself, there is nothing of Acme's.
  const alone = new Assistant(endpoint + "/coffer");
  await alone.signIn(signOn(rootBrowser, "root", passwords.root, { organization: "" }));
  assert.equal(alone.claims.org_id, undefined);
  assert.equal((await alone.read("coffer.list_credentials")).items.length, 0);
  await alone.client.close();
  secrets.push(token, ...[manager, alone].flatMap(({ granted }) => [granted!.access_token, granted!.refresh_token!]));
});

test("a service that is down is named, and the others go on", async () => {
  await docker("stop", "-t", "5", `${id}-mast`);
  const { services: found } = (await root.call("whoami")).value;
  for (const { service, available, reason } of found) {
    assert.equal(available, service !== "mast", service);
    if (!available) assert.match(reason, /connection to it failed|did not answer/);
  }
  await root.refused("write", "mast.create_app", { appId: state.shop }, /mast cannot be used now: .*Nothing was run|outcome of mast\.create_app is unknown/);
  assert.equal((await root.call("search", { query: "create an app" })).value.unavailable[0].service, "mast");
  assert.equal((await root.read("till.list_apps")).apps.length, 1);
  await docker("start", `${id}-mast`);
  await publish("mast", "mast", 8080);
  await ready("mast", "http://mast:8080/");
  const back = (await root.call("whoami")).value.services.find((each: { service: string }) => each.service === "mast");
  assert.ok(back.available, back.reason);
  await root.write("mast.create_app", { appId: state.shop });
  assert.equal(await count("mast", "apps"), 1);
});

test("no log has a token or a secret", async () => {
  secrets.push(root.granted!.access_token, root.granted!.refresh_token!);
  for (const name of [...services.filter((each) => each !== "fleet"), "fleet-proxy", "deck-mcp", "deck"]) {
    const text = await logs(name);
    for (const value of [...secrets, ...Object.values(passwords)]) {
      const line = text.split("\n").find((each) => each.includes(value));
      assert.ok(value && !line, `the log of ${name}: ${line}`);
    }
    if (name === "deck-mcp") assert.match(text, /"operation":"till\.refund_payment","kind":"write","outcome":"ok"/);
  }
});
