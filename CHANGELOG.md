# Changelog

All notable changes to this project are documented in this file. The format
is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- An MCP endpoint, `/mcp`, with which an AI such as Claude Code works in Deck as the operator who signed in, with all of the operator's permissions. It is a process of its own, deck-mcp, from `docker build --target mcp`, and is off until `mcp` in `deck.json`, or `MCP_SERVER`, names it. Its tools find operations in English and Chinese, run them, and tell which services can be used. A service whose operators sign in to another app has its own endpoint, `/mcp/<service>`. Needs a ward with MCP sign-in, and services with `/console/mcp`.
- berth: Admins of an app look after the content plugins that its users submit, on pages of their own. "Submissions" shows every file of a version as plain text, compares it line by line with the approved version before it, points out scripts, characters that do not show and web addresses, and approves or rejects exactly the files that were shown. "Publishers" verifies and suspends, "Listed" suspends and restores plugins, "Reports" resolves what users reported, "Market settings" opens submissions and sets their limits, and "Publish official" uploads a package in the name of the app. Approving, verifying and saving settings fail when another admin changed the same thing meanwhile. An icon that Deck cannot show blocks the approval. They need a berth with `/v1/console/app/submissions`. Deck's proxy takes up to 6 MiB for an official package, so a proxy in front of it must too.
- berth: Operators of Deck's own app manage an app whose `console_app` in Berth is Deck's, without a second sign-in. They see the pages of the app admin alone, and their overview shows the submissions and reports that wait.

### Fixed

- berth: Long arguments and manifests can be scrolled with the keyboard.

## [0.18.0] - 2027-01-01

Released as `v0.18.0`.

### Added

- till: A plan can have a price of its own in CNY, which customers pay period by period with Alipay or WeChat Pay. Subscriptions say when they are prepaid and which payment they wait for, and invoices show the period they pay. Needs till v0.23.0; an older one refuses such a plan.
- till: Alipay and WeChat Pay can be simulated with a switch in their settings, without a merchant account. The switch is shown for a till that has it.

## [0.17.0] - 2027-01-01

Released as `v0.17.0`.

### Added

- ward: The username policy of an app takes the prefix of the usernames given to accounts without one. Needs ward v0.40.0; with an older one the field is not shown.

## [0.16.0] - 2027-01-01

Released as `v0.16.0`.

### Added

- mast: Parameters. Flags that have one value and no rules, such as limits, texts and main switches, are listed on one page and changed there, several at a time. They are saved to the draft and published as before.

### Fixed

- mast: A number too large to be one, such as `1e999`, is not taken as the value of a flag.

## [0.15.0] - 2027-01-01

Released as `v0.15.0`.

### Added

- ward: An app's page "Sign-in" sets what new passwords must be and whether leaked ones are refused, how usernames may be chosen, how long sessions, one-time codes and approvals on another device last, and how often accounts are signed in to, mailed and texted. Forms that set a password follow the app's length. Each part shows once ward can set it, which takes one with `SetSessionPolicy`; with an older one passwords ask for 12 characters as before.
- lark: An app's settings have limits per person: how often they send, show that they type, search and report, what they upload a day, and how many people one message mentions. Each follows lark's configuration until it is set. It needs a lark with `AppSettings.default_limits`, and is hidden with an older one.
- murmur: An app's settings page sets how many characters a post and a comment have, how many files and tags a post has, and how many people a user can follow. It needs a murmur with `AppRules.bounds`; with an older one the section is not shown.
- beacon: An app's page "Settings" changes where its links may lead, which visit gets the credit and for how long, and its events and conversions, and lists who changed what. It needs a Beacon with `/v1/admin/settings` and the role `beacon_settings`; operators without the role can view it.
- parley: An app's page sets how many people a room may have and how many invitations it may make, and lists the latest changes. It needs a Parley with `/v1/admin/settings`, and the role `parley_settings` to change them; with an older one the section is not shown.
- till: "Payment rules" sets the currencies of new payments, the time of the daily reconciliation and the days it looks back, for the whole till. What is not set follows till's configuration. A currency that something still sells in cannot be taken off. It needs a till with `/v1/rules`, and the role `till.settings` to change them.

## [0.14.0] - 2027-01-01

Released as `v0.14.0`.

### Added

- ward: Each app has a switch for signing in from another device, under its sign-in settings. It is off by default and needs ward v0.36.0. Apps that have it on show it among their ways to sign in, and the activity of a user names the sign-ins they approved or refused.

## [0.13.0] - 2027-01-01

Released as `v0.13.0`.

### Added

- ward: Reports of users. An app's page "Reports" lists the users whom others reported, with what was said of them and what came of earlier reports, and they are dismissed or upheld there. Upholding can disable the account with it. It needs ward v0.37.0 and its role `ward.admin`.
- ward: Disabling a user takes a reason and a time after which ward enables them again, and both show on the page of the user. An older ward takes neither, and disables until somebody enables them.
- murmur: Appeals. An app's page "Appeals" lists what authors object to having been taken down, with a copy of it, and an administrator grants or denies each once, with a reply for its author. It needs murmur v0.6.0.
- ward, murmur: The new events of reports and appeals can be picked for a webhook.

## [0.12.0] - 2027-01-01

Released as `v0.12.0`.

### Added

- `pnpm sdk:local` links the clients of the services checked out beside Deck, to try changes that are not published yet. `pnpm sdk:remote` goes back to the published ones.

### Changed

- The example of an order service is no longer in the build. `pnpm dev` still has it at `#/order-ops`.
- bell, beacon, till, quay, weir, mast and lark: Deck sends what their new versions check, so that nobody's change is undone unseen. It works with older versions too, which do not check it.
- berth: A note can only be given with a denial, as Berth keeps none with an approval.

### Security

- weir: The password in a provider's own proxy is not shown, also with an older weir. What an MCP server says of its tools is marked as its own word and shown in full, with characters that do not show named.
- weir: The sign-in of a Grok subscription is only opened at an `https` address.
- mast, quay: Differences and documents name characters that do not show.

### Fixed

- Draining a gateway of Pier says that its clients are asked to reconnect, and warns when no other gateway takes them. It said that they stay.
- The one-time key of Parley stays on the screen until it is saved. It could vanish when the session was renewed.
- What is open and typed stays when a page cannot be read again: the configuration of Pier, a sandbox that is being requested, templates and channels of bell, the pages of beacon and an agent of fleet.
- A dialog cannot be closed while its change is under way, or by a press beside it once something was typed. A change made without a network fails at once instead of being sent later.
- A page of a list that cannot be read is asked for once, with a way to try again, instead of without end.
- mast, quay: What the service refuses, as for want of a permission, is not asked for a second time.
- A slow ward no longer holds up signing in, signing out and calls with a token that is still valid, and two tabs no longer sign each other out.
- An app that joins the users of others leaves their sign-up policy alone. Setting it up closed sign-up for all of them.
- An app whose services cannot be read is not called healthy.
- Older events of Pier's audit log can be read. Every preview link of a sandbox stays until its own preview is revoked.
- An `https://` upstream at an IPv6 address without a port is reached at 443, not 80.
- ward: Changing the sign-up policy names the other apps it reaches. Disabling a machine, and taking roles or addresses from the console itself, are confirmed first. Saving a sign-in provider keeps `takePicture` and `mpScope`.
- till: A refund that the provider refuses is an error, not a success. Money taken back in lost disputes is no longer counted as kept. The days of the flow chart lead to the payments of the same days, in UTC. Unpaid subscriptions are listed apart from past-due ones.
- till, ward: A secret whose answer was lost is not made a second time without a warning.
- beacon: Saving does not undo what someone else saved, and trying again creates nothing twice. Links say when their campaign keeps them from opening. Files of QR codes keep the code in a long name.
- bell: A test is sent with the data, channel and language of the version that is picked. A rollback in which only a secret may differ says so.
- quay: Publishing, discarding, importing and rolling back act on what was reviewed. Rows that are half filled in are errors instead of being left out. A signing key keeps its other settings when its ID changes, and rate limits show their period.
- fleet: Agents that wait to be started again show why and when, and can be stopped, also while the control plane is unavailable.
- berth: An app without a policy for a plugin shows that it follows the default. A failed synchronization, call or cleanup says what happened, and rejecting an approved version says that installs stop working.
- weir: Setting a missing price keeps the settings that a model has. Costs say how much of them is estimated or unknown. Prices are exact. A member's keys are all listed, and a key keeps its expiry to the second. The latest requests follow the project and the days picked. Limits and targets that lack something are errors. A failed publication names the gateways that are too old.
- mast: A flag's changes in type, order of shares and default are told. What teammates change meanwhile is not saved over, and a dialog does what it was opened for. A draft is evaluated as it would be published. An experiment whose control has no conversions shows the difference instead of 0%.
- parley: A user link that somebody else made first is said to conflict.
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
