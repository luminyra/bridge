<img align="right" src="https://images.luminyra.dev/luminyra/github/deck/logo-v5.webp" alt="A wooden ship’s wheel with a teal compass rose." width="96" height="96">

# deck

deck is one web console for all services of the [Luminyra](https://github.com/luminyra) platform. An operator signs in at [ward](https://github.com/luminyra/ward) once, picks an app, and finds its users, payments, notices, files and flags in one place, beside the gateways and credentials of the platform.

<p align="center"><img src="https://images.luminyra.dev/luminyra/github/deck/cover.webp" alt="A wooden helm with a compass star, two gauges and a pair of red levers." width="640"></p>

Deck is a static site. The management pages live here, with one dependency lockfile, one browser entry point and one image. The optional [MCP endpoint](#mcp-operate-deck-from-an-ai) is a process and an image of its own. Each service checks access at its own API.

- **A place for each service.** The sidebar shows workspace pages and five service groups. Services appear directly under their group headings. Select a service to open it directly. Its pages appear in a horizontal navigation bar above the content, and the service list stays in place. Use the top bar to change the app on app-scoped pages. Search for IAM to open Identity & access (ward). Services that refuse the operator and empty groups disappear. An unavailable service keeps its place and shows an error.
- **Scope.** App services follow the selected app. Platform cards stay separate and show the resources available to your current identity. A link to a page of another app picks that one.
- **Apps, in one place.** *Apps* shows where each app is set up and provisions the services you pick. Open an app to filter its services by setup status and review which are in use, turned off, broken or unread. Deploy Ward with `closeSignUp` support first to enforce closed registration at creation. With older versions, Deck closes sign-up in a separate request and pauses provisioning if that fails. Registration can be open between those requests.
- **Workspace.** The overview opens on services with pending work or alerts. Filter by status and app or platform scope, or choose *All services* to see healthy summaries too. The work queue gathers individual items from matching services, with alerts first. Each action opens its original service. Service-level figures, errors and notices remain in the summaries below. Favorites, recent services and separate sign-ins appear beside the queue. The full list uses the same groups as the service directory. Counts refer to services, and a service with both pending work and alerts is counted once in *Needs attention*. Services requiring a separate sign-in appear as links outside the attention counts.
- **Shortcuts.** Open the [service directory](docs/images/directory-zh.webp) at `#/services` to search or star a service. Favorites and the four most recently opened service names sync separately across tabs for the same operator. Deck only shows links for services visible to that operator.
- **One user, everywhere.** *Find a user* looks somebody up by their whole email address, username, phone number or ID, and shows what every service knows of them.
- **One search** (⌘K). Use English or Chinese service names, service codes or aliases such as IAM. Exact service and app matches take precedence over free-form lookups. The command menu keeps recent pages in memory within the current session and app. Ward user details are excluded.
- **From an AI.** Claude Code and other MCP clients sign in as the operator and do what the operator can do in Deck, by way of [deck-mcp](#mcp-operate-deck-from-an-ai).

## Status

The next version of Deck owns the management pages for Ward, Bell, Till, Mast, Beacon, Crate, Murmur, Lark, Parley, Quay, Weir, Coffer, Fleet and Berth, along with the six Operations pages below. Each deployment enables the services it needs.

### Operations

Enable each page separately by setting its server to the **service root**. These pages follow the signed-in identity across app selections. They are included in the same image as the other pages.

| Page | Server setting | What you can see or do |
| --- | --- | --- |
| Atoll `#/atoll` | `ATOLL_SERVER` → Atoll | See templates, recent leases and active sandboxes. Create, extend or end your own sandboxes. |
| Isle `#/isle` | `ISLE_SERVER` → Atoll | Sample one running lease every 10 seconds via Atoll's stats API. The Isle provider must support stats. |
| Crew `#/crew` | `CREW_SERVER` → Fleet | Inspect executor sessions and the oldest 200 outstanding commands. |
| Tide `#/tide` | `TIDE_SERVER` → Fleet | Inspect scheduling intervals and up to 100 committed transitions observed since Fleet started. |
| Tug `#/tug` | `TUG_SERVER` → Fleet | Browse local processes and dependencies at the displayed observation time. |
| Pier `#/pier` | `PIER_SERVER` → Pier admin listener | Inspect a single gateway or manage cluster routes, rate limits, draining and connected devices. |

Once the latest 100 leases are full, Deck also requests `GET /v1/leases?active=true`. Deploy the updated Atoll API to include older active leases. A limited-coverage label appears when the server omits the filter marker or the active list reaches 100. The two pages never share the contents of responses across sessions.

Use the same Ward app for Atoll and Isle. For a separate app, set both `ATOLL_APP` and `ISLE_APP` to its ID. Creating and extending leases requires `sandbox_builder` in that app and in the organization when acting in one.

Crew, Tide and Tug use Fleet's read-only admin endpoints. For a separate Fleet app, set each enabled page's `<SERVICE>_APP` to that app ID. Crew and Tide show local mode if no workers are configured. For Tug, periodically export `tug ps -json` to a private file and set `FLEET_TUG_SNAPSHOT` on Fleet to that path. Replace the file by atomic rename. Refreshing the page reads the last snapshot. It never runs a command on the host.

### Pier

Point `services.pier.upstream` (or `PIER_SERVER`) at the private Pier admin **listener root**. Pier defaults to `127.0.0.1:9901`, so a separate container needs a private address accessible from the Deck proxy. Keep `admin.allow_remote` off to restrict raw status to loopback. Deck never proxies raw `/status`, metrics, probes or gateway commands.

Set Pier’s `admin.console_app` to the Ward operator app ID. This audience is independent of gateway clients. If the operator app differs from Deck’s, set `services.pier.client_id` (or `PIER_APP`) to its ID. Grant human users the appropriate role in that app.

- A standalone gateway exposes read-only node status to `admin.console_role` (default `pier.viewer`).
- With `pier control`, `#/pier` detects cluster mode. Viewers can inspect node traffic, configuration and release history. Grant `admin.operator_role` (default `pier.operator`) separately for changes, device lists and audit events. Operators can review and publish service routes and rate limits, roll back to an earlier configuration, drain or resume a node and disconnect a specific connection.

A successful write records the target state. Check node heartbeats for the applied revision and drain state. If another operator published first, review the new baseline before retrying. A reconnect invalidates the old disconnect request.

### Weir gateways

Point `services.weir.upstream` (or `WEIR_SERVER`) at `weir control` or `weir serve`. The optional `services.weir.public_url` (or `WEIR_PUBLIC_URL`) is the client address used in setup instructions. Admins use `#/weir/gateways` to review draft route and provider changes, publish a snapshot to independent gateways, check traffic and revision acknowledgements, drain or resume nodes and open the audit log.

The built-in gateway in `serve` uses edits immediately and does not appear in the independent node list. Rolling back publishes a new revision and leaves the draft intact. Changing a provider’s endpoint, headers, proxy or platform options can stop forwarding on older snapshots until the next publication. Weir rejects rollbacks with mismatched provider bindings.

### Parley

The Audio, video and meetings workspace at `#/parley` shows open rooms against the selected app’s quota, plus rooms created, observed connections and participant-seconds for the current UTC day. Search room history by title or ID, filter by type and status, and page through 20 rooms at a time. Open a room to inspect its capacity and dates. For open rooms, refresh media activity to see connected identities and their published microphone, camera and screen tracks. Each sample has a timestamp. For rooms with more than 20 connections, filter the sample by identity or page through 20 connections at a time. The publishing summary covers the entire sample. Filter and page changes make no network requests. Nodes that omit track details appear as “Track information unavailable”. Update the RTC node and Parley API before Deck. Deploy Parley with `PARLEY_WARD_ISSUER`, `PARLEY_ADMIN_APP` (the Ward operator app) and `PARLEY_ADMIN_TENANTS` (space-separated delegated app IDs, including those eligible for enrollment). Every human operator with `parley_admin` in that Ward app can read all listed tenants.

Set Deck’s `services.parley.upstream` or `PARLEY_SERVER` to the Parley service root. For a separate operator app, set `PARLEY_APP` to the same ID as `PARLEY_ADMIN_APP`. Deck forwards approved operator reads, enrollment, and user link changes. Room details list the application identities of owners and members, including past members. Operators with parley_admin and parley_link_users can link an identity to a verified Ward user of the selected app or remove the link. Links apply across that app’s rooms and appear in the unified user profile. They do not grant room access. Apply the Parley schema migration before upgrading. For linking, the Parley operator token must be allowed to read that user at the configured Ward issuer’s /v1/apps/{app}/users/{user} endpoint. Opening a Parley workspace does not require the separate enrollment role. Guest invitations and media tickets stay outside Deck. An app’s page also sets how many people a new room may have and how many invitations a room may make, and lists the latest changes. Changing them requires parley_settings in addition to parley_admin. Only a human with both parley_admin and parley_enroll can receive the one-time backend key when creating a delegated tenant. Save it in the application backend’s secret store before closing the dialog.

### Fleet

The [Fleet workspace](modules/fleet/README.md) opens on the operations overview at `#/fleet`. Use `#/fleet/agents` for the agent directory, lifecycle actions, recent events and resource samples. Use `#/fleet/nodes` to inspect worker capacity and follow an outstanding Crew command into its recent Tide transitions when these services are available. In `pnpm look` the tasks are simulated and changes stay in memory until the preview server stops.

Open `#/fleet/tasks` for recorded Agent task outcomes or `#/fleet/audit` for operator actions. Both pages use server-side filters and cursor pagination, with no background polling. See the [history and audit notes](modules/fleet/README.md#task-history-and-audit-log) for data coverage and upgrade behavior.

For a live instance, set `FLEET_SERVER` to the Fleet service root. Set Fleet's `FLEET_WARD_ISSUER` and `FLEET_WARD_APP` to the issuer and app used by deck. Its operators need the `fleet_admin` role in that app. Never put the Fleet management token in deck.

The agent list requests up to 20 agents per page. Search applies to the full catalog, and resource totals cover all agents even while the list is filtered. On an older Fleet returning an array, Deck filters and pages that response locally. The selected agent has a link at `#/fleet/agents?agent=<id>`. Older `#/fleet?agent=<id>` links keep working. Follow its worker ID into Crew, a command ID into Tide, its caller ID into Berth approvals and its lease ID into Atoll or Isle. Crew and Tide each keep a bounded history, so an older command may be missing. For a model named `weir/<name>`, Deck offers a search in Weir. With a public Weir URL configured, Quay can check which route would handle the model endpoint. A Tug search by cluster name is a lookup only.

### Beacon

For a static deployment, enable Growth at `#/beacon` by adding `"beacon": {"server": "/api/beacon/"}` to the existing services in `config.json`. Forward only `/api/beacon/v1/admin/` to Beacon's private `/v1/admin/`, preserving Authorization, and reject other Beacon paths. Set `client_id` on this entry for a separate Ward sign-in. Deployments using the settings generator can set `BEACON_SERVER` and optionally `BEACON_APP`. The service checks the operator role for the selected application and supplies its environment and exact HTTPS destination list. Deck proxies only the management prefix `/v1/admin/`. Public redirects belong on Beacon's branded origin. No service keys belong in Deck.

1. Choose an app, then create a campaign with an approved landing page. Set its optional schedule in local time.
2. Browse or search each resource list by name or ID, including short codes for links. List pages and relationship pickers use the catalog endpoint under the selected app and environment. Add channels and placements at `#/beacon/sources`. Create one short link per placement at `#/beacon/links`. Enable personal referrals where appropriate. Link ownership stays fixed for reporting. Changing the campaign destination keeps its QR codes usable. Pause to stop temporarily or revoke permanently.
3. Copy a short URL or generate SVG and PNG locally. The ZIP contains SVGs for enabled, unexpired links and campaigns matching the filters, including scheduled campaigns. Test the printed code after activation.
4. Set where an app’s links may lead, the attribution model and window, and its events and conversions on its Settings page, which also lists who changed what. Only an operator with `beacon_settings` can save. A destination that an active campaign uses cannot be removed.
5. Filter `#/beacon/funnel` by campaign, channel, placement, link or distribution (direct vs. personal referral). Enter up to twelve event names in order for a window of at most 93 days. The default report follows redirects through landing to Ward registration. Redirects can include previews or bots. Anonymous touches are distinct until linked to a known user. The first or last touch setting affects Ward registration only. Other outcomes use the application's configured policy.

In `pnpm look`, preview links use reserved example domains and all edits stay in memory.

### Berth

Upgrade Berth before rolling out Deck. New installs require the server to advertise `checksExpectedVersion` and check `expectedVersion` against the offered version. If the version changes, review its tools and permissions again. Existing installations remain accessible on older servers.

Deck accepts compressed plugin packages up to 20 MiB. Base64 encoding adds about a third, so the Deck proxy and Berth's REST gateway allow a 27 MiB JSON body on `POST /v1/console/plugins:import` only, and 6 MiB on `POST /v1/console/app/official`, which takes content packages up to 4 MiB. `/mcp` takes 7 MiB, for the same package from an AI. Configure any upstream proxy to allow these sizes on the corresponding routes. Other routes keep the 4 MiB limit.

Plugin sign-ins return to Deck, which passes Berth's ticket on with the session of whoever is signed in. Only the user who started a sign-in can finish it. List Deck's address in the `return_urls` of the app in Berth. Approvals, plugin manifests and the files of submitted plugins are shown as plain text, with each character that does not show named in its place.

Set `BERTH_SERVER` to the Berth service root to enable the plugin marketplace, installations and approvals at `#/berth`. The operator manages sources and reviews versions. The app admin manages policies, approvals and audit records, and the content plugins of the app: submissions, publishers, listings, reports and market settings. Deck checks these roles through `/v1/console/me`. Both the development server and nginx restrict requests to [the Berth console routes](deploy/berth.routes). Neither exposes the machine admin API, the bridge or MCP.

An app in Berth can name Deck's own Ward app as its `console_app`. Operators with the app's console roles there then manage it with the sign-in they already have, and leave `BERTH_APP` unset. They see the pages of the app admin alone, as they have no installs of their own.

With both services enabled, open **插件与工具** in a Fleet agent with a configured `berthMachineId`. Its plugin access and pending approvals use the Berth session. If `BERTH_APP` names a separate Ward app, open Berth to sign in first. The machine ID identifies the caller for these policies. Configuring the agent's own MCP connection is separate.

## Try it

Node 24 and pnpm, which `package.json` pins:

```sh
pnpm install
pnpm look           # deck over made-up data: no service has to run
```

<p align="center"><img src="docs/images/work-queue-zh.webp" alt="The Deck workspace with service groups in the sidebar and pending work and alerts in the overview." width="760"></p>

Deck imports the published TypeScript SDK packages from npm, at the versions
that `package.json` and the lockfile pin. They are public, so an install needs
no token. Deck does not download service repositories, read sibling checkouts,
or maintain SDK generation and release logic. Publishing the current SDK package
remains the responsibility of each service's release workflow.

To try changes to the clients that are not published yet, run `pnpm sdk:local`.
It links the package of every `../<service>/sdk/typescript`, whose `dist` has to
be built first. `pnpm sdk:remote` removes the links and installs the published
packages again. Neither changes the versions in `package.json`.

### Platform SDK coverage

Deck calls Atoll (including Isle statistics), Berth, Coffer, Ward and Weir
through their TypeScript clients where the client exposes the same operation.
Console-only routes, delegated access and older-server compatibility checks
still use the management endpoints.

The current Beacon, Bell, Crate, Lark, Mast and Murmur clients expose end-user
operations. Pier provides a WebSocket client. Till's customer API omits
operator filters and payment details. Deck checks these packages at install
time and keeps the corresponding admin HTTP requests separate. When upgrading
a pin, check the identity, filters and response schema against the console
before switching a route.

### Service entry contract

Deck uses a versioned service manifest for the service directory and service
routes. Existing built-in services default to `native`, so their current Deck
modules, routes and permission checks stay unchanged. A service can declare a
different entry in `src/services.ts`:

~~~ts
{
  serviceId: "orders",
  displayName: "Orders",
  category: "business",
  entry: { mode: "embedded", url: "https://orders.example.com/ops" },
  requiredPermissions: ["orders.viewer"],
  supportedAppScope: ["*"],
  healthCheck: "https://orders.example.com/healthz",
  auditEventNamespace: "orders",
  contextProtocolVersion: "v1"
}
~~~

The three entry modes have separate boundaries:

- `native` loads a Deck module and must not include an entry URL.
- `embedded` opens a controlled iframe with a sandbox. Deck accepts resize and
  load-error messages only from the exact configured origin.
- `external` opens the service console in a new tab and adds the public app
  context to the URL.

For `embedded` and `external`, Deck passes this `v1` context:

~~~json
{
  "appId": "app_demo",
  "userId": "user_demo",
  "locale": "zh-CN",
  "timezone": "Asia/Singapore",
  "permissions": [],
  "traceId": "trace_demo",
  "contextVersion": "v1"
}
~~~

The context is URL-safe encoded and contains no long-lived token. The target
service still authenticates the operator and checks its own permissions. Deck
does not automatically execute navigation or audit messages yet, because their
payload and server-side audit contract are not defined. The manifest schema,
URL checks, context builder and origin checks live in
`src/lib/service-manifest.ts`.

## Configure

### Choose services in a file

Copy [config/deck.example.json](config/deck.example.json) to `config/deck.json` and keep only the services you want. Permissions still apply. For a local demo this entire file is enough:

~~~json
{
  "services": {
    "till": {},
    "bell": {},
    "crate": {}
  }
}
~~~

Run `pnpm look` and refresh the browser after an edit. The demo supplies its own mock issuer, identities and APIs. Omitting the file enables all demo services. Built test previews use all fixtures.

The workspace app directory opens on external business apps. Switch to **Internal apps** to launch the enabled service consoles directly, using the same service list and access checks as the sidebar. Opening a service preserves the selected business app. Additional internal registrations appear separately, and Ward retains the full registration directory for identity administration. Deck recognizes its own sign-in app, the built-in Ward console and each enabled service’s configured sign-in app. Add any other management registrations by Ward app ID in the optional top-level `internal_app_ids` array. For example, `"internal_app_ids": ["ops-console", "staff-tools"]` puts those two registrations in the internal group. This display setting changes neither permissions nor account sharing. In Look, the bookstore is an external app, Coffer has its own management registration, and the demo assigns 内部实验台 to the internal group by default.

**Set up a business app.** In **Apps → Internal apps**, use the setup action on a service card and search by Ward name or part of an app ID. Selecting a result takes you to that application's setup screen. Opening the picker or cancelling makes no changes. Existing app detail links and service consoles remain available.

| Services | What Deck can do for a Ward app |
| --- | --- |
| Bell, Till, Mast, Crate, Murmur, Lark | Enroll the current app through the service admin API and configure a Ward read key when authorized. |
| Weir | Find the linked gateway application by Ward issuer and app ID. Open its settings, or create a linked application with explicitly selected model and provider grants. Configure the per-app Ward read key in Weir first. The Ward link alone does not issue an inference key. |
| Beacon, Parley, Berth | Activate a deployment-approved app from its setup card. Beacon uses a prepared enrollment target, Parley creates a delegated tenant and shows its backend key once, and Berth activates a prepared app specification. Each service enforces a separate human enrollment role and persists the result in PostgreSQL. Deployment instructions remain available on the card for older installations. |
| Ward | The business app is already registered here. |
| Quay, Coffer, Fleet, Atoll, Isle, Crew, Tide, Tug, Pier | These consoles manage other resources. There is no equivalent business-app enrollment operation. |

For real services with `pnpm dev` or Docker, supply the Ward issuer and Deck client ID in the lowercase fields `issuer` and `client_id`. Give each enabled service an `upstream` management API base that the proxy can reach. Each service may have a separate `client_id`. Optional settings include `look_domain`, `upstream_ca_file` and a service's `tls_name` for the image (see [Image](#image)), `services.weir.public_url` and `file_origins` for Crate or Lark. Keep credentials out of the file.

~~~sh
docker run --rm -p 127.0.0.1:8080:80 --mount "type=bind,source=$PWD/config/deck.json,target=/etc/deck/deck.json,readonly" deck
~~~

With a file present, omitted services stay disabled even if their old environment variables remain set. Recreate the container after editing a bind-mounted file. Without a file, the existing environment-variable setup below still works. Selecting services here does not start or stop backend processes.

### Browser configuration

`config.json`, beside `index.html`, names ward, deck's app there and the services:

```json
{
  "issuer": "https://auth.example.com",
  "client_id": "<deck's app>",
  "look_domain": "example.com",
  "services": {
    "ward": { "server": "/api/ward/" },
    "till": { "server": "/api/till/" },
    "weir": { "server": "/api/weir/", "public_url": "https://models.example.com/relay" },
    "coffer": { "server": "/api/coffer/", "client_id": "<coffer's app>" }
  }
}
```

- `issuer` is ward's `issuer`, and `client_id` the ID of [deck's app](#the-app-at-ward).
- `services` has those that deck shows, by name. `server` is where the service's console API is: a path on deck's own origin, which a reverse proxy passes on, as the [image](#deploy) does, or an address, whose service then lists deck's origin among its CORS origins.
- A service's own `client_id` is for one whose operators [sign in to another app](#coffer).
- Set `services.weir.public_url` to the HTTPS base clients use to reach Weir. Include any path prefix and leave off `/v1` and `/mcp`. Deck uses it for key setup commands and the MCP endpoint. When absent, only the key can be copied. Example commands contain a placeholder instead of the issued key.
- `look_domain`, optional, is the domain in which the consoles [share the language, the scheme and the theme color](console/README.md#one-look-in-all-of-a-deployments-consoles).

<p align="center"><a href="https://images.luminyra.dev/luminyra/github/deck/demo.webp"><img src="https://images.luminyra.dev/luminyra/github/deck/demo.webp" alt="deck shows Payments to a till viewer, hides it when access is denied and marks it unavailable if till does not respond." width="760"></a></p>

### The app at ward

All services take the operators of one ward app, deck's. It needs:

- deck's address, such as `https://deck.example.com/`, as redirect URI and post-logout redirect URI, and its origin among the allowed origins;
- no sign-up, and no user who is not an operator.

**Name it in each service** as the app of its console: `console.app` of ward, bell, crate, murmur and lark, `admin.console_app` of till, `auth.console_app` of mast and `ward.app` of quay. weir takes it as one of `ward.apps`. Set the redirect URI, post-logout URI and allowed origin to Deck's addresses for every operator app you use.

**Keep it out of every service's `apps`**, weir's `ward.apps` aside. Those are the apps the platform serves, and their users are customers. till refuses to start with it there; do not count on that elsewhere.

**Roles** carry the service's name, so that whoever publishes flags does not thereby publish the gateway's configuration:

| Service | Roles |
| --- | --- |
| ward | `ward.admin` |
| bell, till | `<service>.viewer`, `<service>.admin` |
| crate, murmur, lark | `<service>.viewer`, `<service>.admin`, and `<service>.settings` for whoever sets up apps, their rules and keys. An admin does not have it by itself, nor the other way round |
| parley | `parley_admin` in the operator app, and `parley_settings` to change the limits of rooms |
| beacon | `beacon_admin` by default, and `beacon_settings` to change an app’s settings; both configurable per app |
| mast | `mast.viewer`, `mast.editor`, `mast.publisher` |
| quay | `quay.viewer`, `quay.editor`, `quay.publisher` |
| pier | Human user in Pier’s operator app with `pier.viewer` or, on the control process, `pier.operator` (configurable) |
| fleet, crew, tide, tug | `fleet_admin` in the operator app |
| berth | Ward users can manage their own plugins. The configured `berth_operator` and `berth_admin` roles grant additional access. |
| atoll, isle | The caller's own leases. Creating and extending require `sandbox_builder` as described under Operations |
| weir | `weir.admin`. List the app in `ward.admin_only_apps` in the same step as in `ward.apps`: otherwise everybody in it becomes a member of weir, who can make keys |

mast and quay also take the plain names `viewer`, `editor` and `publisher` by default, and mast `admin` and `operator`, from when each had an app of its own. In a shared app they would count in both. List the prefixed names alone:

```toml
# mast
[auth]
viewer_roles = ["mast.viewer"]
editor_roles = ["mast.editor"]
publisher_roles = ["mast.publisher"]
```

```toml
# quay control
[ward]
viewer_roles = ["quay.viewer"]
editor_roles = ["quay.editor"]
publisher_roles = ["quay.publisher"]
```

Finding users, and the list of all apps, need `ward.admin`. Without it the apps to pick from are those that the operator's services name.

### Setting up an app in a service

The [app setup page](docs/images/app-setup-zh.webp) shows each visible service and its current status.

Create the app once at Ward. Ward owns its ID, name, icon and user pool. In *Apps*, choose which services should serve that ID. Each service keeps its own settings and checks the operator's role. Turning off file uploads in Crate, for example, leaves payments in Till alone.

Bell, Till, Mast, Crate, Murmur and Lark support three operations for this workflow. Paths are relative to the service's management API.

| Operation | Request | What Deck uses |
| --- | --- | --- |
| List apps served here | `GET /v1/admin/apps` | The `apps` list contains `appId` and `enabled`. Services can also report a configuration problem. |
| Set up an existing Ward app | `POST /v1/admin/apps` | Send `appId`. Bell also takes `defaultLocale`. |
| Supply the app's Ward credential | `POST /v1/admin/apps/{appId}:setWardKey` | Send `key`. Each service validates and stores it. |

For an older Till, Deck checks the legacy list if the standard list returns HTTP 404. A failed write never triggers a write to the other endpoint. Existing Till clients can continue to use `/v1/apps` after the server upgrade.

### coffer

coffer's managers are users of the app that its machines belong to, which is not deck's. Name that app as `client_id` of `coffer`, and give it deck's address and origin as above. deck signs the operator in to it when they first open coffer. Ward asks nothing then if both apps share their users, and otherwise shows its login page. An app shares another's users from the start or never: `shareUsersWith` is set as the app is created.

The session is coffer's alone, also where it is given no `client_id`: a manager switches it between their organizations at the head of coffer's pages, and the other services do not notice. It may end before deck's, and is then begun again when coffer is opened.

## Deploy

Deploy Deck and the service APIs. Ward continues to serve OIDC and the end-user sign-in pages. Use the control plane (`quay control`) for `QUAY_SERVER`. Build Fleet with `make build` and remove the old `-web` option from startup commands.

### Moving an existing deployment

1. Register Deck's base URL and origin at Ward. A deployment can keep separate operator apps using the corresponding `<SERVICE>_APP`. Weir's browser session now uses Ward. Weir has no passwords of its own after v0.37.0; its API keys remain available to API clients.
2. Configure the service roots below, then check sign-in, access and callbacks for each service. Only grant operators the roles they need. The Fleet browser requires a Ward user with `fleet_admin`.
3. Change old links to use the service prefix. For example, a payment at `#/payments/<id>` moves to `#/till/payments/<id>`, and an approval to `#/coffer/approvals/<id>`. Set Coffer's console URL to Deck's base URL.
4. Retire the old management sites and their redirect URIs after testing the new addresses. Keep the Ward issuer and login pages available.

### Image

Build from the Deck directory alone. The image includes the UI and proxies only configured services. Replace the example upstream addresses with ones reachable from the container.

```sh
docker build -t deck .
docker run -p 127.0.0.1:8080:80 -e WARD_ISSUER=https://auth.example.com -e DECK_APP="${DECK_APP:?set the operator app ID}" \
  -e WARD_SERVER=http://ward:8080 -e QUAY_SERVER=http://quay-control:8081 \
  -e ATOLL_SERVER=https://atoll.example.com -e ISLE_SERVER=https://atoll.example.com \
  -e CREW_SERVER=https://fleet.example.com -e TIDE_SERVER=https://fleet.example.com \
  -e BERTH_SERVER=https://berth.example.com -e PIER_SERVER=http://pier:9901 \
  -e TUG_SERVER=https://fleet.example.com -e FLEET_SERVER=https://fleet.example.com deck
```

If Fleet listens on loopback, use a protected reverse proxy reachable from the Deck container. Run `docker build --target mcp -t deck-mcp . && sh test/image.sh deck deck-mcp` to check the proxy paths and headers.

| Variable | Meaning |
| --- | --- |
| `WARD_ISSUER`, `DECK_APP` | required: ward's issuer, and deck's app there |
| `DECK_INTERNAL_APP_IDS` | Optional space-separated Ward app IDs for additional internal apps, equivalent to the JSON array `internal_app_ids`. |
| `<SERVICE>_SERVER` | where the service's console API is, such as `TILL_SERVER`: `http://` or `https://`, with a path if it has one. A service without it is not shown. At least one is needed |
| `<SERVICE>_APP` | the service's own app at ward, as for `COFFER_APP` |
| `UPSTREAM_CA_FILE` | Optional path in the container of a PEM file with the certificate authorities of private upstreams, trusted beside the public ones |
| `<SERVICE>_TLS_NAME` | Optional name that the certificate of the service's `https://` upstream must be for, as for `TILL_TLS_NAME`. By default the host in `<SERVICE>_SERVER` |
| `WEIR_PUBLIC_URL` | Optional HTTPS client base, e.g. `https://models.example.com/relay`. `WEIR_SERVER` still determines the admin API upstream. |
| `CRATE_FILES`, `LARK_FILES` | Space-separated origins serving Crate files and Lark attachments. The image allows those image sources in its content security policy. |
| `LOOK_DOMAIN` | `look_domain` |
| `MCP_SERVER` | Optional address of [deck-mcp](#mcp-operate-deck-from-an-ai), without a path. Without it Deck has no MCP endpoint |

- **Only the console API is passed on** under `/api/<service>/`. Operations routes allow specific methods and paths for leases, port previews, templates, stats and the three Fleet reads (`GET /api/crew`, `GET /api/tide`, `GET /api/tug`). Under `/v1/admin/` Pier allows GET for `status`, `cluster`, `audit` and paged `devices` queries, and POST for `publish`, `rollback`, `drain` and `kick`. The worker endpoint `/crew/` and sandbox commands and files stay private. `deploy/<service>.routes` lists the operations of each restricted service, one per line, for both nginx and the development proxy.
- Other consoles use `/v1/admin/` for bell, crate, murmur and lark, `/weir/v1/` for weir, `/api/` for Fleet and `/v1/` for the rest. For example, `/api/fleet/api/info` reaches Fleet's `/api/info`.
- The `Origin` and `Cookie` headers are dropped on the way, so no service needs CORS for deck. Tokens travel in `Authorization` alone.
- **The certificate of an `https://` upstream is checked**, as the operator's token goes there: one that is expired, for another name or from an unknown authority gives 502. For a private authority, mount its certificate and name it in `UPSTREAM_CA_FILE`. A certificate is matched by DNS name, so for an upstream given by IP address set `<SERVICE>_TLS_NAME`. There is no setting to skip the check. An `http://` upstream has none and belongs on the same host or a network you trust.
- **Addresses are resolved as the container starts.** Restart it when a service's name leads elsewhere.
- Put TLS in front: browsers offer the cryptography that signing in needs to secure origins alone. A service behind deck sees the proxies in `X-Forwarded-For`; list deck among its trusted proxies where it has such a setting.

On another host, upload `dist/` with a `config.json`, pass the same paths on, and set the headers of [`deploy/nginx.conf.template`](deploy/nginx.conf.template).

The template allows connections to Deck and the Ward issuer. When a browser calls a service directly across origins, add the exact service origin to `connect-src` and allow Deck's origin in that service's CORS settings. For example, a direct connection to Till needs `connect-src 'self' https://auth.example.com https://till.example.com`. The image's same-origin proxy needs no extra origins. Weir's client URL only appears in instructions.

### MCP: operate Deck from an AI

`deck-mcp` lets an MCP client such as Claude Code work in Deck as the operator who signed in. It can do everything that the operator can do there, refunds and deletions included, and Deck asks for no further approval. For an AI that should only look things up, sign in with an account that has only viewer roles. The design is in [docs/mcp.md](docs/mcp.md).

```sh
docker build --target mcp -t deck-mcp .
```

Run it beside Deck with the same configuration, and add these:

```json
{
  "mcp": { "upstream": "http://deck-mcp:8090", "public_url": "https://deck.example.com/mcp" }
}
```

- `mcp.upstream`, or `MCP_SERVER`, is where Deck's nginx finds deck-mcp. nginx then passes on `/mcp` and `/.well-known/oauth-protected-resource`, and nothing else of it. Start deck-mcp first, as nginx resolves the name when it starts.
- `mcp.public_url`, or `MCP_PUBLIC_URL`, is the address that clients use, ending in `/mcp`. deck-mcp needs it.
- deck-mcp reads `/etc/deck/deck.json`, or the file that `DECK_CONFIG` names, or without one the variables of the [image](#image): `WARD_ISSUER`, `DECK_APP`, `<SERVICE>_SERVER`, `<SERVICE>_APP`, `<SERVICE>_TLS_NAME` and `UPSTREAM_CA_FILE`. It listens on port 8090, or `PORT`, and answers `/healthz`.
- It must reach ward at the issuer's address, for the keys that tokens are signed with, and each service at its `upstream`. List it among a service's trusted proxies, as Deck is.
- **At ward**, add the same address as a resource:

```toml
[[mcp.resources]]
url = "https://deck.example.com/mcp"
app = ""
```

Then each operator adds it, and signs in from `/mcp` in Claude Code:

```sh
claude mcp add --transport http deck https://deck.example.com/mcp
```

The AI has four tools. `search` finds operations by intent, in English or Chinese. `read` runs those that change nothing and refuses others. `write` runs those that change something. `whoami` shows the account and which services can be used. An operation is `<service>.<tool>`, such as `till.refund_payment`, and comes from the service's own `/console/mcp`, so a service needs a version that has it.

**A service with its own app** at ward, as with `COFFER_APP`, takes other tokens and has an endpoint of its own. Give ward a second resource with that app, and add it as a second server:

```sh
claude mcp add --transport http deck-coffer https://deck.example.com/mcp/coffer
```

**An operator in organizations**, whose credentials Coffer keeps apart, picks the one to work for on ward's page when signing in. To work for another, sign in again from `/mcp`, or add the same address under a second name.

deck-mcp checks each token against ward's keys, sends it to the configured services alone, and follows no redirect with it. It keeps nothing but the lists of tools, for five minutes. Its log has the name, outcome and duration of each call, without arguments, results or tokens. A `write` is sent once. If its answer is lost or takes longer than five and a half minutes, the AI is told that the outcome is unknown and to read the current state first. What services return can have text that users wrote. deck-mcp tells the model to treat it as data, which is a reminder and no protection.

`pnpm test:platform` tries the whole of it on real services: it builds ward, Bell, Till, Mast, Murmur, Coffer, Quay and Fleet from the repositories beside this one, starts them in containers with PostgreSQL, deck-mcp and Deck's nginx, signs in with the official MCP SDK from nothing but the address, and checks in the databases what came of the calls. Payments are Till's simulated ones. It needs Docker, Go and OpenSSL, takes under two minutes, and removes everything that it starts. Build the two images first and name them:

```sh
docker build -t deck . && docker build --target mcp -t deck-mcp .
DECK_IMAGE=deck DECK_MCP_IMAGE=deck-mcp pnpm test:platform
```

In development `pnpm dev` passes the same paths on with `mcp` in `config/deck.json`, and `pnpm dev:mcp` runs deck-mcp with that file. Set its `public_url` to `http://localhost:5173/mcp` and `upstream` to `http://127.0.0.1:8090`.

## Develop

```sh
pnpm look             # over made-up data; the cookie look=till-error shows a till that fails (look/mock.ts)
pnpm lint && pnpm test && pnpm build  # build includes types:check
pnpm exec playwright install --only-shell chromium
pnpm test:browser     # Deck navigation, service integration, Fleet workflows and accessibility
pnpm test:modules     # isolated module suites, including the Ward sign-in fixture
pnpm test:contracts   # check Mast, Till and Bell against sibling backend sources
```

CI splits each of the light and dark page suites into two shards. To reproduce one, run `DECK_PAGE_SHARD=1 node --test '--test-name-pattern=^\S+ light' test/look.browser.ts` with the corresponding shard number and scheme. Leave `DECK_PAGE_SHARD` unset for all pages.

`pnpm test:browser` builds Deck once for all its files, in [`test/built.ts`](test/built.ts). A file that runs by itself builds its own.

Without an operator file, `TILL_SERVER=http://127.0.0.1:8081 pnpm dev` passes `/api/till/` on to a running service. It needs a `public/config.json`, which git ignores.

The host router in `src/router.tsx` mounts the overview, service directory, apps and people pages from `src/features/`. The shell lives in `src/components/layout/`. Its sidebar and command menu use `src/lib/workspace-pages.ts` for workspace destinations and `src/lib/navigation.ts` for service groups. The Operations views live in `src/features/operations/`. Each service with its own router lives in `modules/<name>/`. The entry in `src/embed.tsx` inside that module receives the server address and Ward session from Deck. Each router and its translations have a separate TypeScript project so their type registrations stay local. All pages share one installation of [@luminyra/console](console/README.md).

Building Deck and running the unified preview require only this checkout. The isolated browser suites use one HTML fixture in `test/fixture` to test redirects, access errors and other module behavior. Their test applications are excluded from the production entry. The Ward sign-in suite also runs the real login handler with fake accounts. For that suite install Go and OpenSSL and put the Ward checkout at `../ward` or set `WARD_SOURCE` to its absolute path.

CI runs the browser tests of one or two modules in a job. The Deck workflows cover refunds, approval changes and key setup using the unified entry. For local contract checks, keep the checkouts named `deck`, `mast`, `till` and `bell` under the same directory and install Go matching the backend modules. Missing sources or skipped Go tests fail the contract check. CI checks these backend sources at their current `main` branches, matching the public SDK source policy. Use current checkouts to reproduce those checks locally.

### Adding a console

1. Use [Till](modules/till/src/embed.tsx) as an example for a routed module, or [Operations](src/features/operations/operation.tsx) for a single view. Keep dependencies and build configuration at the root.
2. Add the service and its probe to `src/places.ts`, register its loader in `src/services.ts`, and import any module stylesheet in `src/styles.css`. Add the navigation group and labels in both languages.
3. Add the service in `deploy/services.envsh`. To restrict it to single operations, list them in `deploy/<service>.routes`, name the service in the `case` there, and add its requests to `test/proxy-requests.txt`, which the tests send to both nginx and the development proxy. Expose only the APIs the console uses.
4. Register sample data in `look/mock.ts`, cover the page in `test/look.browser.ts` and keep module-specific tests beside their code. Include each new isolated browser suite in the CI module matrix.
5. For the MCP endpoint, import the module's catalogs in `mcp/src/glossary.ts`, which lets a Chinese query find the service's operations. Name the process that a service shares with another in `mcp/src/catalog.ts`.
