# Changelog

All notable changes to this project are documented in this file. The format
is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- murmur: The page of a post or a report opens whatever types its files have.
- murmur: When the whole text of a post, a comment or a report cannot be read, its page says so and waits with taking it down or dismissing it.
- murmur: A reason may be typed in several lines. Taking a post down from its report says that its comments go too. When a new key got no answer, Deck says that it may have been made.
- lark: Settling a report shows who is silenced already and until when, and tells people of the same name apart by their ID.
- lark: Apps that were just set up or deleted are known without reloading the page.
- crate: A file's page no longer shows the content that was opened of the file before.
- crate: Restoring purposes keeps each answer with its purpose, and lists those that have only unfinished uploads. A change that cannot be undone is confirmed also while the number of files is not known.
- crate, lark: Settings cannot be typed in while they are being saved, which lost what was typed.
- coffer: A link to something of another organization says so. Refusals say in Chinese too what is wrong. Revoking a grant shows its places, and other grants that let the machine go on.

## [0.11.0] - 2026-12-31

Released as `v0.11.0`.

### Changed

- The clients of the services come from npm at pinned versions. Installing Deck and building its image need no GitHub token any more.

### Security

- A plugin's OAuth sign-in returns to the installed plugins, where Deck finishes it as the signed-in user with Berth's new `CompleteAuthorization`. An older Berth, which finishes by itself, keeps working. A newer Berth needs this version of Deck.
- Approvals in Berth and Fleet, and the manifests that Berth's operators review, show characters that do not show or that change the order of the text by their code, with a warning above. Coffer already did.
- The image checks the certificate of `https://` upstreams against the public authorities and the host name, and answers 502 when it does not hold. Set `UPSTREAM_CA_FILE` for a private authority, and `<SERVICE>_TLS_NAME` when the certificate is for another name than the one in `<SERVICE>_SERVER`. In `deck.json` these are `upstream_ca_file` and a service's `tls_name`.

## [0.10.0] - 2026-12-31

Released as `v0.10.0`.

### Added

- Services can declare an entry in the console, shown with an example of an order service.

### Changed

- Dialogs, forms and lists use the controls of Deck instead of those of the browser.
- Complete the Chinese translation.

### Fixed

- Pass Atoll port previews and Berth's hosted runtime on in the image, which answered both with 404.
- List the port previews of a lease, so that they can be revoked. The list always said that there were none.
- Refuse in the development proxy and in `pnpm look` the service calls that the image refuses.
- Make the nodes of the flow graphs readable again. Since they became Deck buttons, their labels had nearly the color of the background.
- Show one arrow per service in the Tug list, and let its rows fill the width.

## [0.9.1] - 2026-12-30

Released as `v0.9.1`.

### Fixed

- Reject oversized Lark word list insertions before the browser lays out the text. Keep the previous list intact and show the size limit.

## [0.9.0] - 2026-12-30

Released as `v0.9.0`.

### Added

- Issue and revoke Beacon invitations and review redemption history.
- Configure Ward registration policies per application.
- Expose Fleet control-plane state and keep reads available while pausing writes when coordination is unavailable.
- Show Berth hosted runtime capacity and allow operators to reclaim idle cells.
- Display safe Parley RTC node aliases in room details.
- Manage Atoll lease previews from the sandbox operation view.
- Inspect and operate Pier gateway clusters, including routes, rate limits, releases, draining and connected devices.
- Add independent Weir gateway management with snapshot publication, rollback, node draining and audit history.

## [0.8.0] - 2026-12-29

Released as `v0.8.0`.

### Added

- Manage Quay client version policies and bind them to routes.
- Edit and reorder gateway, deny and redirect rules in Quay site sets.
- Follow both resources through search, draft review, publication and audit history.

## [0.7.0] - 2026-12-29

Released as `v0.7.0`.

### Added

- Operate Fleet's server-side batch queue from agent and worker views, including cross-page previews, progress, cancellation, failure details and retries.
- Show persisted worker admission settings and batch audit references after Fleet restarts.


## [0.6.0] - 2026-12-29

Released as `v0.6.0`.

### Added

- Manage Fleet worker admission and capacity, inspect assignments and review audit history.
- Start or stop selected agents with bounded concurrency and cancel pending dispatches.

## [0.5.0] - 2026-12-29

Released as `v0.5.0`.

### Removed

- The Weir pages no longer set or change passwords: Weir has none after v0.37.0. Deck never showed these forms, since its operators sign in at Ward.

## [0.4.0] - 2026-12-29

Released as `v0.4.0`.

### Added

- The Parley workspace shows each delegated app’s open room quota and daily usage. Operators can search and filter room history and inspect microphone, camera and screen activity in open rooms.
- A lowercase JSON configuration file selects services in the demo, development proxy and nginx image. Existing environment-based deployments keep working.

### Changed

- The workspace brings alerts and pending items into one queue. App details have their own page with setup filters and per-service actions. The sidebar lists services directly under each group heading, with page links under the active service.

- Deck uses the shared app setup endpoints for Till and can still provision apps on older Till servers.

## [0.3.0] - 2026-12-28

Released as `v0.3.0`.

### Added

- The workspace filters services by scope, pending work and alerts. The service directory supports favorites and per-operator shortcuts.
- Follow an agent from Fleet to its worker, command, sandbox or plugin approvals. Atoll and Isle also look for active leases beyond the most recent 100.
- Configure `WEIR_PUBLIC_URL` for model and MCP client instructions. Without a public address, example commands use a placeholder for the key.

### Fixed

- A service with a separate sign-in can expire without ending the shared session. A failed app lookup identifies the service that could not answer.
- App setup stops if an older Ward cannot close sign-up. User lookups from Till use the payment's app.
- The proxy allows larger requests only for Berth package imports.

### Changed

- Deck now builds its management pages from local modules. One image includes Fleet and all other services. Configure only the APIs used in your deployment.
- Shared components and styles now live in the private `console/` package. Deck builds without cloning other Luminyra repositories.

## [0.2.0] - 2026-12-27

Released as `v0.2.0`.

### Added

- A page of apps: which services each app of ward is set up in and how it stands there, with the way to its settings in each. A new app is made there, and set up in the services that are picked; each gets a key of the app at ward that only reads, which deck makes and does not keep. What fails can be tried again, and only that is.

### Changed

- A user that was found, and every record in the consoles of the services, opens in a dialog over its list, with an address of its own. Closing it leads back to the page it was opened from, also from one console to another.

### Fixed

- A service that refuses every token, such as one set up for another ward, says so on its card and its pages. It signed the operator out of every service, again after each sign-in.
- The search for a user says why when ward does not answer or does not list its apps, and that users cannot be looked up where ward refuses the operator. It said that there was no such user.

## [0.1.0] - 2026-12-27

Released as `v0.1.0`.

### Added

- One console for the services of the platform: a rail with a place for each, the pages of the one that is open beside it, and one picked app for all of them. The pages are those of the services' own consoles.
- A first page with a card of every service: a few figures and what waits for somebody.
- A page about one user, found by what they sign in with or by their ID, with what every service knows of them.
- One sign-in at ward for all services, and a second one, which asks nothing, for a service whose operators have an app of their own there.
- An nginx image that passes on the console API of each configured service, and nothing else of it.
- The consoles of ward, bell, till, mast, crate, murmur, lark, quay, weir and coffer. An app that is made in one of them can be picked at once.
- coffer has a session of its own at ward, which its managers switch between their organizations without the other services noticing.
- A card on the first page shows four of what waits, and leads to the rest.
- The settings of apps in crate, murmur and lark: their rules, word lists, webhooks, push services and keys. Changing them takes the role `<service>.settings`.
- Picking another app, and going elsewhere by the search, ask first where something that was typed is not saved.
- `CRATE_FILES` and `LARK_FILES`, which name the origins that the pictures of crate and lark are shown from.
