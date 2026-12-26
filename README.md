<img align="right" src="https://images.luminyra.dev/luminyra/github/deck/logo-v5.webp" alt="A wooden ship’s wheel with a teal compass rose." width="96" height="96">

# deck

deck is one web console for all services of the [Luminyra](https://github.com/luminyra) platform. An operator signs in at [ward](https://github.com/luminyra/ward) once, picks an app, and finds its users, payments, notices, files and flags in one place, beside the gateways and credentials of the platform.

<p align="center"><img src="https://images.luminyra.dev/luminyra/github/deck/cover.webp" alt="A wooden helm with a compass star, two gauges and a pair of red levers." width="640"></p>

It is a static site and has no server of its own. The pages are those of the services' own consoles, which stay in the services' repositories and go on working by themselves; deck embeds them. What somebody may do is decided by each service at every call.

- **A place for each service.** The rail at the left has the services that are configured, those about the picked app over those about the platform. One that refuses the operator is not shown, and one that does not answer is marked and holds up nothing else.
- **One app for all pages.** The app picked over the list of pages holds in every service. A link to a page of another app picks that one.
- **Apps, in one place.** *Apps* shows which services each app is set up in, makes new ones at ward and sets them up in the services you pick. The settings stay in each service.
- **What waits for somebody**, on the first page, from every service.
- **One user, everywhere.** *Find a user* looks somebody up by their whole email address, username, phone number or ID, and shows what every service knows of them.
- **One search** (⌘K): the pages of the open service and what it finds itself, the other services, the apps and users.

## Status

Not released yet. The consoles of all ten services are embedded: ward, bell, till, mast, crate, murmur, lark, quay, weir and coffer.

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
    "coffer": { "server": "/api/coffer/", "client_id": "<coffer's app>" }
  }
}
```

- `issuer` is ward's `issuer`, and `client_id` the ID of [deck's app](#the-app-at-ward).
- `services` has those that deck shows, by name. `server` is where the service's console API is: a path on deck's own origin, which a reverse proxy passes on, as the [image](#deploy) does, or an address, whose service then lists deck's origin among its CORS origins.
- A service's own `client_id` is for one whose operators [sign in to another app](#coffer).
- `look_domain`, optional, is the domain in which the consoles [share the language, the scheme and the theme color](https://github.com/luminyra/theme/tree/main/console#one-look-in-all-of-a-deployments-consoles).

<p align="center"><a href="https://images.luminyra.dev/luminyra/github/deck/demo.webp"><img src="https://images.luminyra.dev/luminyra/github/deck/demo.webp" alt="deck shows Payments to a till viewer, hides it when access is denied and marks it unavailable if till does not respond." width="760"></a></p>

### The app at ward

All services take the operators of one ward app, deck's. It needs:

- deck's address, such as `https://deck.example.com/`, as redirect URI and post-logout redirect URI, and its origin among the allowed origins;
- no sign-up, and no user who is not an operator.

**Name it in each service** as the app of its console: `console.app` of ward, bell, crate, murmur and lark, `admin.console_app` of till, `auth.console_app` of mast and `ward.app` of quay. weir takes it as one of `ward.apps`. A service has one such app: its own console, where it is still in use, then signs in to the same one, so add that console's address to the app too.

**Keep it out of every service's `apps`**, weir's `ward.apps` aside. Those are the apps the platform serves, and their users are customers. till refuses to start with it there; do not count on that elsewhere.

**Roles** carry the service's name, so that whoever publishes flags does not thereby publish the gateway's configuration:

| Service | Roles |
| --- | --- |
| ward | `ward.admin` |
| bell, till | `<service>.viewer`, `<service>.admin` |
| crate, murmur, lark | `<service>.viewer`, `<service>.admin`, and `<service>.settings` for whoever sets up apps, their rules and keys. An admin does not have it by itself, nor the other way round |
| mast | `mast.viewer`, `mast.editor`, `mast.publisher` |
| quay | `quay.viewer`, `quay.editor`, `quay.publisher` |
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

The image serves deck and passes the services' APIs on:

```sh
docker build -t deck .
docker run -p 8080:80 -e WARD_ISSUER=https://auth.example.com -e DECK_APP=<deck's app> \
  -e WARD_SERVER=http://ward:8080 -e TILL_SERVER=http://till:8081 deck
```

| Variable | Meaning |
| --- | --- |
| `WARD_ISSUER`, `DECK_APP` | required: ward's issuer, and deck's app there |
| `<SERVICE>_SERVER` | where the service's console API is, such as `TILL_SERVER`: `http://` or `https://`, with a path if it has one. A service without it is not shown. At least one is needed |
| `<SERVICE>_APP` | the service's own app at ward, as for `COFFER_APP` |
| `CRATE_FILES`, `LARK_FILES` | the origins that the files of crate, and the attachments of lark, are served from, with spaces between them, so that pictures show in their pages: the same as of [crate's](https://github.com/luminyra/crate/tree/main/web#deploy) and [lark's](https://github.com/luminyra/lark/tree/main/web#deploy) own consoles |
| `LOOK_DOMAIN` | `look_domain` |

- **Only the console API is passed on**, under `/api/<service>/`: `/v1/admin/` of bell, crate, murmur and lark, `/weir/v1/` of weir, and `/v1/` of the others. Metrics, webhooks and all other paths answer 404.
- The `Origin` and `Cookie` headers are dropped on the way, so no service needs CORS for deck. Tokens travel in `Authorization` alone.
- **Addresses are resolved as the container starts.** Restart it when a service's name leads elsewhere.
- Put TLS in front: browsers offer the cryptography that signing in needs to secure origins alone. A service behind deck sees the proxies in `X-Forwarded-For`; list deck among its trusted proxies where it has such a setting.

On another host, upload `dist/` with a `config.json`, pass the same paths on, and set the headers of [`deploy/nginx.conf.template`](deploy/nginx.conf.template).

## Develop

```sh
pnpm look             # over made-up data; the cookie look=till-error shows a till that fails (look/mock.ts)
pnpm lint && pnpm types:check && pnpm test && pnpm build
pnpm exec playwright install chromium
pnpm test:browser     # every page, axe, the policy, and how deck and the consoles go together; about eight minutes
```

`TILL_SERVER=http://127.0.0.1:8081 pnpm dev` passes `/api/till/` on to a running service. It needs a `public/config.json`, which git ignores.

`src/places.ts` lists the services and the paths deck calls; `src/services.ts` their icons and consoles; `src/context` who is signed in, which services are open to them and the picked app; and `src/features` deck's own pages. What the consoles share, the way they are embedded included, is [@luminyra/console](https://github.com/luminyra/theme/tree/main/console).

### Adding a console

All ten services are listed; one without a console here is not shown. Once its console [can be embedded](https://github.com/luminyra/theme/tree/main/console#embedding-a-console):

1. Add the dependency, by a commit: `"bell-console": "github:luminyra/bell#<sha>&path:/web"`.
2. Load it in `src/services.ts`: `bell: { …, load: () => import("bell-console/embed") }`.
3. Import its `bell-console/embed.css` in `src/styles.css`.
4. Add it to `consoles` in `look/mock.ts`, and its pages to `test/look.browser.ts`.

Every console uses deck's copy of `@luminyra/console`: when a console needs a newer one, name that commit here too.
