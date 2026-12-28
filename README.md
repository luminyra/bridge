<img align="right" src="https://images.luminyra.dev/luminyra/github/deck/logo-v5.webp" alt="A wooden ship’s wheel with a teal compass rose." width="96" height="96">

# deck

deck is one web console for all services of the [Luminyra](https://github.com/luminyra) platform. An operator signs in at [ward](https://github.com/luminyra/ward) once, picks an app, and finds its users, payments, notices, files and flags in one place, beside the gateways and credentials of the platform.

<p align="center"><img src="https://images.luminyra.dev/luminyra/github/deck/cover.webp" alt="A wooden helm with a compass star, two gauges and a pair of red levers." width="640"></p>

Deck is a static site. The management pages live here, with one dependency lockfile, one browser entry point and one image. Each service checks access at its own API.

- **A place for each service.** The rail and search menu group services under Security, App services, Traffic, AI services and Operations. Search for IAM to open Identity & access (ward). Services that refuse the operator and empty groups disappear. An unavailable service keeps its place and shows an error.
- **Scope.** App services follow the selected app. Platform cards stay separate and show the resources available to your current identity. A link to a page of another app picks that one.
- **Apps, in one place.** *Apps* shows where each app is set up and provisions the services you pick. Deploy Ward with `closeSignUp` support first to enforce closed registration at creation. With older versions, Deck closes sign-up in a separate request and pauses provisioning if that fails. Registration can be open between those requests.
- **Workspace.** Filter by scope, pending work or alerts. The figures on the filters count services. Visible and starred cards load first, then the remaining summaries. Services that require a separate sign-in are identified in the review views.
- **Shortcuts.** Open the service directory at `#/services` to search or star a service. Favorites and the four most recently opened service names sync separately across tabs for the same operator. Deck only shows links for services visible to that operator.
- **One user, everywhere.** *Find a user* looks somebody up by their whole email address, username, phone number or ID, and shows what every service knows of them.
- **One search** (⌘K). Use English or Chinese service names, service codes or aliases such as IAM. Exact service and app matches take precedence over free-form lookups. The command menu keeps recent pages in memory within the current session and app. Ward user details are excluded.

## Status

Deck v0.3.0 owns the management pages for Ward, Bell, Till, Mast, Crate, Murmur, Lark, Quay, Weir, Coffer, Fleet and Berth, along with the five Operations pages below. Each deployment enables the services it needs.

### Parley

The Audio, video and meetings workspace at `#/parley` shows open rooms against the selected app’s quota, plus rooms created, observed connections and participant-seconds for the current UTC day. Search room history by title or ID, filter by type and status, and page through 20 rooms at a time. Open a room to inspect its capacity and dates. For open rooms, refresh media activity to see connected identities and their published microphone, camera and screen tracks. Each sample has a timestamp. For rooms with more than 20 connections, filter the sample by identity or page through 20 connections at a time. The publishing summary covers the entire sample. Filter and page changes make no network requests. Nodes that omit track details appear as “Track information unavailable”. Update the RTC node and Parley API before Deck. Deploy Parley with `PARLEY_WARD_ISSUER`, `PARLEY_ADMIN_APP` (the Ward operator app) and `PARLEY_ADMIN_TENANTS` (space-separated delegated app IDs, including those eligible for enrollment). Every human operator with `parley_admin` in that Ward app can read all listed tenants.

Set Deck’s `PARLEY_SERVER` to the Parley service root. For a separate operator app, set `PARLEY_APP` to the same ID as `PARLEY_ADMIN_APP`. Deck forwards approved operator reads, enrollment, and user link changes. Room details list the application identities of owners and members, including past members. Operators with parley_admin and parley_link_users can link an identity to a verified Ward user of the selected app or remove the link. Links apply across that app’s rooms and appear in the unified user profile. They do not grant room access. Apply the Parley schema migration before upgrading. For linking, the Parley operator token must be allowed to read that user at the configured Ward issuer’s /v1/apps/{app}/users/{user} endpoint. Opening a Parley workspace does not require the separate enrollment role. Guest invitations and media tickets stay outside Deck. Only a human with both parley_admin and parley_enroll can receive the one-time backend key when creating a delegated tenant. Save it in the application backend’s secret store before closing the dialog.

### Operations

Enable each page separately by setting its server to the **service root**. These pages follow the signed-in identity across app selections. They are included in the same image as the other pages.

| Page | Server setting | What you can see or do |
| --- | --- | --- |
| Atoll `#/atoll` | `ATOLL_SERVER` → Atoll | See templates, recent leases and active sandboxes. Create, extend or end your own sandboxes. |
| Isle `#/isle` | `ISLE_SERVER` → Atoll | Sample one running lease every 10 seconds via Atoll's stats API. The Isle provider must support stats. |
| Crew `#/crew` | `CREW_SERVER` → Fleet | Inspect executor sessions and the oldest 200 outstanding commands. |
| Tide `#/tide` | `TIDE_SERVER` → Fleet | Inspect scheduling intervals and up to 100 committed transitions observed since Fleet started. |
| Tug `#/tug` | `TUG_SERVER` → Fleet | Browse local processes and dependencies at the displayed observation time. |

Once the latest 100 leases are full, Deck also requests `GET /v1/leases?active=true`. Deploy the updated Atoll API to include older active leases. A limited-coverage label appears when the server omits the filter marker or the active list reaches 100. The two pages never share the contents of responses across sessions.

Use the same Ward app for Atoll and Isle. For a separate app, set both `ATOLL_APP` and `ISLE_APP` to its ID. Creating and extending leases requires `sandbox_builder` in that app and in the organization when acting in one.

Crew, Tide and Tug use Fleet's read-only admin endpoints. For a separate Fleet app, set each enabled page's `<SERVICE>_APP` to that app ID. Crew and Tide show local mode if no workers are configured. For Tug, periodically export `tug ps -json` to a private file and set `FLEET_TUG_SNAPSHOT` on Fleet to that path. Replace the file by atomic rename. Refreshing the page reads the last snapshot. It never runs a command on the host.

### Fleet

The [Fleet module](modules/fleet/README.md) manages local and remote agents, tasks, events and sandbox readings at `#/fleet`. In `pnpm look` the tasks are simulated and changes stay in memory until the preview server stops.

For a live instance, set `FLEET_SERVER` to the Fleet service root. Set Fleet's `FLEET_WARD_ISSUER` and `FLEET_WARD_APP` to the issuer and app used by deck. Its operators need the `fleet_admin` role in that app. Never put the Fleet management token in deck.

The selected agent has a link at `#/fleet?agent=<id>`. Follow its worker ID into Crew, a command ID into Tide, its caller ID into Berth approvals and its lease ID into Atoll or Isle. Crew and Tide each keep a bounded history, so an older command may be missing. For a model named `weir/<name>`, Deck offers a search in Weir. With a public Weir URL configured, Quay can check which route would handle the model endpoint. A Tug search by cluster name is a lookup only.

### Berth

Upgrade Berth before rolling out Deck. New installs require the server to advertise `checksExpectedVersion` and check `expectedVersion` against the offered version. If the version changes, review its tools and permissions again. Existing installations remain accessible on older servers.

Set `BERTH_SERVER` to the Berth service root to enable the plugin marketplace, installations and approvals at `#/berth`. The operator manages sources and reviews versions. The app admin manages policies, approvals and audit records. Deck checks these roles through `/v1/console/me`. Both the development server and nginx restrict requests to [the Berth console routes](deploy/berth.routes). Neither exposes the machine admin API, the bridge or MCP.

With both services enabled, open **插件与工具** in a Fleet agent with a configured `berthMachineId`. Its plugin access and pending approvals use the Berth session. If `BERTH_APP` names a separate Ward app, open Berth to sign in first. The machine ID identifies the caller for these policies. Configuring the agent's own MCP connection is separate.

## Try it

Node 24 and pnpm, which `package.json` pins:

```sh
pnpm install
pnpm look           # deck over made-up data: no service has to run
```

<p align="center"><img src="docs/images/home.webp" alt="The first page of deck: the services at the left, and a card for each with its figures and what waits for somebody." width="760"></p>

## Configure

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
| mast | `mast.viewer`, `mast.editor`, `mast.publisher` |
| quay | `quay.viewer`, `quay.editor`, `quay.publisher` |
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

### coffer

coffer's managers are users of the app that its machines belong to, which is not deck's. Name that app as `client_id` of `coffer`, and give it deck's address and origin as above. deck signs the operator in to it when they first open coffer. Ward asks nothing then if both apps share their users, and otherwise shows its login page. An app shares another's users from the start or never: `shareUsersWith` is set as the app is created.

The session is coffer's alone, also where it is given no `client_id`: a manager switches it between their organizations at the head of coffer's pages, and the other services do not notice. It may end before deck's, and is then begun again when coffer is opened.

## Deploy

Deploy Deck and the service APIs. Ward continues to serve OIDC and the end-user sign-in pages. Use the control plane (`quay control`) for `QUAY_SERVER`. Build Fleet with `make build` and remove the old `-web` option from startup commands.

### Moving an existing deployment

1. Register Deck's base URL and origin at Ward. A deployment can keep separate operator apps using the corresponding `<SERVICE>_APP`. Weir's browser session now uses Ward. Local Weir passwords and API keys remain available to API clients.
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
  -e BERTH_SERVER=https://berth.example.com \
  -e TUG_SERVER=https://fleet.example.com -e FLEET_SERVER=https://fleet.example.com deck
```

If Fleet listens on loopback, use a protected reverse proxy reachable from the Deck container. Run `sh test/image.sh deck` to check the proxy paths and headers.

| Variable | Meaning |
| --- | --- |
| `WARD_ISSUER`, `DECK_APP` | required: ward's issuer, and deck's app there |
| `<SERVICE>_SERVER` | where the service's console API is, such as `TILL_SERVER`: `http://` or `https://`, with a path if it has one. A service without it is not shown. At least one is needed |
| `<SERVICE>_APP` | the service's own app at ward, as for `COFFER_APP` |
| `WEIR_PUBLIC_URL` | Optional HTTPS client base, e.g. `https://models.example.com/relay`. `WEIR_SERVER` still determines the admin API upstream. |
| `CRATE_FILES`, `LARK_FILES` | Space-separated origins serving Crate files and Lark attachments. The image allows those image sources in its content security policy. |
| `LOOK_DOMAIN` | `look_domain` |

- **Only the console API is passed on** under `/api/<service>/`. Operations routes allow specific methods and paths for leases, templates, stats and the three Fleet reads (`GET /api/crew`, `GET /api/tide`, `GET /api/tug`). The worker endpoint `/crew/` and sandbox commands, files and previews stay private.
- Other consoles use `/v1/admin/` for bell, crate, murmur and lark, `/weir/v1/` for weir, `/api/` for Fleet and `/v1/` for the rest. For example, `/api/fleet/api/info` reaches Fleet's `/api/info`.
- The `Origin` and `Cookie` headers are dropped on the way, so no service needs CORS for deck. Tokens travel in `Authorization` alone.
- **Addresses are resolved as the container starts.** Restart it when a service's name leads elsewhere.
- Put TLS in front: browsers offer the cryptography that signing in needs to secure origins alone. A service behind deck sees the proxies in `X-Forwarded-For`; list deck among its trusted proxies where it has such a setting.

On another host, upload `dist/` with a `config.json`, pass the same paths on, and set the headers of [`deploy/nginx.conf.template`](deploy/nginx.conf.template).

The template allows connections to Deck and the Ward issuer. When a browser calls a service directly across origins, add the exact service origin to `connect-src` and allow Deck's origin in that service's CORS settings. For example, a direct connection to Till needs `connect-src 'self' https://auth.example.com https://till.example.com`. The image's same-origin proxy needs no extra origins. Weir's client URL only appears in instructions.

## Develop

```sh
pnpm look             # over made-up data; the cookie look=till-error shows a till that fails (look/mock.ts)
pnpm lint && pnpm types:check && pnpm test && pnpm build
pnpm exec playwright install chromium
pnpm test:browser     # Deck navigation, service integration, Fleet workflows and accessibility
pnpm test:modules     # isolated module suites, including the Ward sign-in fixture
pnpm test:contracts   # check Mast, Till and Bell against sibling backend sources
```

`TILL_SERVER=http://127.0.0.1:8081 pnpm dev` passes `/api/till/` on to a running service. It needs a `public/config.json`, which git ignores.

The application shell and Operations pages live in `src/`. Each service with its own router lives in `modules/<name>/`. The entry in `src/embed.tsx` inside that module receives the server address and Ward session from Deck. Each router and its translations have a separate TypeScript project so their type registrations stay local. All pages share one installation of [@luminyra/console](console/README.md).

Building Deck and running the unified preview require only this checkout. The isolated browser suites use one HTML fixture in `test/fixture` to test redirects, access errors and other module behavior. Their test applications are excluded from the production entry. The Ward sign-in suite also runs the real login handler with fake accounts. For that suite install Go and OpenSSL and put the Ward checkout at `../ward` or set `WARD_SOURCE` to its absolute path.

CI runs each module's browser tests as a separate job. The Deck workflows cover refunds, approval changes and key setup using the unified entry. For local contract checks, keep the checkouts named `deck`, `mast`, `till` and `bell` under the same directory and install Go matching the backend modules. Missing sources or skipped Go tests fail the contract check. CI pins public backend revisions in [the workflow](.github/workflows/ci.yml). Update these pins with any corresponding contract changes.

### Adding a console

1. Use [Till](modules/till/src/embed.tsx) as an example for a routed module, or [Operations](src/features/operations/operation.tsx) for a single view. Keep dependencies and build configuration at the root.
2. Add the service and its probe to `src/places.ts`, register its loader in `src/services.ts`, and import any module stylesheet in `src/styles.css`. Add the navigation group and labels in both languages.
3. Add proxy paths in `deploy/services.envsh` and exercise them in `test/image.sh`. Expose only the APIs the console uses.
4. Register sample data in `look/mock.ts`, cover the page in `test/look.browser.ts` and keep module-specific tests beside their code. Include each new isolated browser suite in the CI module matrix.
