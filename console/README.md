# Deck console components

The private `@luminyra/console` package contains the controls, translations and CSS shared by Deck's modules. Deck installs it from this directory and supplies React and the other runtime dependencies. Its `styles.css` imports the tokens and color palette before the component styles.

## What is in it

Each file of `src` is an import, such as `@luminyra/console/data-table/data-table`.

| For | Files |
| --- | --- |
| Starting up | `console` (`renderConsole`), `theme-provider`, `lib/i18n`, `lib/look`, `vite` (the first paint waits for the picked scheme), `lib/query` (sessions that end, errors as toasts, lists read again after a change), `styles.css` |
| Around the page | `shell`, `sidebar`, `lib/products` (the color of each console), `user-menu`, `command-palette`, `crumbs`, `page-header`, `not-found` |
| The overview | `overview`: `Counts`, `Todos`, `Picture` and their columns |
| Charts and flows | `charts/metric`, `charts/sparkline`, `charts/time-chart`, `charts/donut`, `charts/bar-list`, `charts/state-bar`, `flow-graph`, `flow-empty`, `entity-icon`, `lib/chart-colors`: see [Charts and flows](#charts-and-flows) |
| Lists | `data-table/*`, `lib/pages` (`readPart`, for an API whose pages may be empty and go on), `filters`, `lib/use-filters` (filters in the page's address), `cells`, `row-menu`, `tags`, `when` |
| What machines wrote | `plain-text` (`PlainText`, `Name`) and `lib/marks`: plain text that names each character a reader may not see, for whatever a person approves |
| Apps | `app-mark` and `lib/apps`: see [Apps and their icons](#apps-and-their-icons) |
| Records | `records`: see [Records in dialogs](#records-in-dialogs); `detail-header`, `section`, `facts` |
| Forms and dialogs | `form-dialog`, `form-section`, `form-field`, `confirm-dialog`, `secret-dialog`, `unsaved`, `select-dropdown`, `combobox-dropdown`, `check-list`, `tag-input`, `date-picker`, `segmented`, `accent-picker` |
| In deck | `embed`, `lib/host`: see [Embedding a console](#embedding-a-console) |
| States | `error-alert`, `empty-state`, `booting`, `ui/skeleton` |
| Signing in | `entry-page`, with the `look-menus` for the language and the scheme in its corner; `lib/ward` signs in at [ward](https://github.com/luminyra/ward), keeps the session in the tab and renews it; `lib/oidc` holds the protocol's checks alone |
| Basic controls | `ui/*`, [shadcn/ui](https://ui.shadcn.com) on [Base UI](https://base-ui.com) |

Use `SelectDropdown` for a fixed set of values and `ComboboxDropdown` for a searchable list of choices. Use `SuggestionInput` when a value may be typed freely. Date fields use `DatePicker` or `DateTimePicker`, and destructive actions use `ConfirmDialog`. These shared controls handle the popup, focus and keyboard interactions across modules.

A part belongs here when two consoles draw it alike, or differ only in what they pass to it. What a product alone has, such as its API client, its navigation, what it does when a sign-in fails, or a dialog with steps of its own, stays in that console: do not add a switch here for one of them.

A console gives its texts to `startI18n`, with an instance of i18next that is its own, made in its `lib/text.ts`. They lie over the shared ones, so a console may also reword a shared text by using its key. Components read them with `useTranslation`; everything else imports `i18n` from `lib/text`, never `i18next` itself, whose instance nobody starts. `lib/format` is JavaScript with types beside it, because Node's test runner reads it from `node_modules`.

## One look in all of a deployment's consoles

The language, the theme color and the light or dark scheme are picked by three buttons in the top bar. Each console keeps them for itself, unless its `config.json` names a `look_domain`:

```json
{ "look_domain": "example.com" }
```

The domain is the console's own host or one above it, and the same in every console and in ward's `look_domain`. A pick in one console then holds in all of them, and so does one of the language or the scheme on ward's login page, which has no theme color; a console that is open follows when it is looked at again, and keeps what is typed in it. The picks are in cookies of that domain: `luminyra_language` (`en`, `zh-CN`), `luminyra_theme` (`light`, `dark`, `system`) and `luminyra_accent` (the name of a theme color, or `custom-` and the six hex digits of one's own). They are `Secure` over HTTPS and `SameSite=Lax`, last a year and are renewed at each visit, because Safari drops what a script wrote after a week. Every host of the domain gets them and may set them, so a value that is none of these is ignored.

The first of these decides: what was just picked on the page, the cookies, what the console kept by itself, and what the browser asks for. The first console opened after the setting is made shares what it had kept. The others then follow it. A domain that is not above the console, an IP address and `localhost` share nothing, nor does one that browsers keep for registering names, such as `co.uk`. The sidebar and what was opened lately stay each console's own. A blue that a console kept from when it was the default of all is not shared, as consoles used to write it down for everyone.

## A color for each console

Each console has a theme color of its own, in `lib/products`, so that one sees which it is: ward blue, weir teal, quay violet, mast orange, coffer graphite, bell pink, till green, crate butter, murmur plum, lark sky and deck, the console of them all, indigo. It holds until the user picks a color, which then holds in all consoles that share a look; "The console's own" goes back. The color of a state never follows it: `ok`, `warn`, `bad` and `info` are the same everywhere.

## Apps and their icons

An app's name and icon are set in one place, its settings at [ward](https://github.com/luminyra/ward), and shown by `AppMark` wherever a console names the app:

```tsx
const apps = useAppProfiles(session.config.issuer, ids); // from lib/apps
const app = apps.get(id);
<AppMark id={id} name={app?.name ?? id} icon={app?.icon_url} size="sm" beside />
```

- Without an icon, while it is on its way and when it cannot be had, the letters of the name stand there on a tint, in a box of the same size. The tint is by the `id`: pass the app's ID at ward, and it is the same in every console and on ward's login page.
- Sizes are `xs` (20 pixels), `sm` (28), `md` (40) and `lg` (48, the head of a detail page). The browser picks the image for its screen from those of 64, 128 and 256 pixels that ward has.
- The mark is an image with the app's name. Pass `beside` where the name is written next to it.
- `useAppProfiles` asks ward from the browser, up to 50 apps in a request, without the session. What it hears holds for a minute, and is read again when a page opens or the window is looked at after that. While ward is out of reach it is an empty map: no error, no toast, and nothing that a form waits for. IDs that are not as ward makes them, lowercase UUIDs, are not asked about.
- The console's `Content-Security-Policy` needs ward's origin in `img-src`, beside `connect-src`, where it is for signing in.

## Charts and flows

Draw one only where it answers a question of the page faster than its number or its table does.

| To say | Use |
| --- | --- |
| A headline number, how it went and how it compares | `Metric` in `Figures`. `change` compares with the range before it, as long as this one, and `good` says which way is better, or `"none"`. |
| A trend by the day | `TimeChart`, `kind="bar"` for counts and `"line"` for durations |
| The parts of one total, up to six | `Donut` |
| Who or what has the most | `BarList`. Give `onOpen`, which leads to the list filtered to that one. |
| How many are in each state | `StateBar` |
| What leads where | `FlowGraph` |
| A flow with nothing in it | `FlowEmpty`, with the next step as `action` |

A `FlowGraph` is columns, nodes and links, and it lays them out itself:

```tsx
<FlowGraph
  label={t("flow.label")}
  columns={[{ title: t("hosts") }, { title: t("routes"), share: 1.25 }]}
  nodes={[
    { id: "host:a", column: 0, label: "a.example.com", sub: "2 routes", icon: <EntityIcon kind="host" /> },
    { id: "route:x", column: 1, label: "/v1/*", icon: <EntityIcon kind="route" />, tone: "bad", state: t("noCluster") },
  ]}
  links={[{ from: "host:a", to: "route:x", value: 1, color: color(0) }]}
  detail={(node) => <Detail id={node.id} />}
  table={(kept) => <RouteTable routes={routes.filter((r) => kept.has(`route:${r.name}`))} />}
/>
```

- A band's width is its `value`. Its `color` tells what it leads to apart, so take it by the thing and not by its rank, and name the thing on its node. Say in `legend` what width and color stand for.
- `tone` is for what needs a look. A node whose tone is not `ok` needs its `state` in words.
- `dashed` is a way taken only on a condition, such as a backup.
- A column is as wide as its names need, and a `share` tells how what is left over is divided. Names without the room take two lines, broken after a dot, a slash or a hyphen; icons and what is said below the names give way first.
- `table` is required: it stands in where the names do not fit on two lines either, and always below 600 pixels for four columns, 522 for three and 336 for two. `kept` holds the nodes that a search left.
- Nodes are drawn in the order they are given. In a column of more than 14, those with the same `group` fold into one.
- Without a `search` it still has a search box; `toolbar={false}` takes the bar away, for a flow of a few nodes. `matches` reads what words cannot find, such as a pasted address.
- Pages keep their data out of this package, and never fill a gap with made-up numbers: no data is an empty state.

`color(slot)` is the palette: six slots that hold on white and on the dark card, are told apart with a color vision deficiency and stay the same in every theme color; past six, `-1` is the gray of the rest. The marks of vendors stay in the console that has them, passed to `EntityIcon` as `mark`.

Only `TimeChart` and `Donut` draw with Recharts, an optional peer. Load what uses them with `lazy`, so that the page does not wait for it. The others are plain SVG and HTML.

## A new console

Add a module in [Deck](https://github.com/luminyra/deck#adding-a-console). [Till](https://github.com/luminyra/deck/tree/main/modules/till) shows a complete router, a service client, local translations and an overview. Deck owns the sign-in flow, browser entry, dependencies and deployment. Each service still authorizes every API call.

Use `PageHeader`, `DataTable`, `DetailHeader`, `Section`, `FormDialog` and `FormSection` to match the rest of the workspace. Test both languages and color schemes, including empty, failed and denied responses. Keep module-specific behavior in Deck and share reusable controls here.

The colors come with the package: add the console to `lib/products` with a color no other has, or it is blue; the user may pick another. The [charts'](#charts-and-flows) come with it too.

## Records in dialogs

A record, such as one payment, opens in a dialog over its list. It is a route under the list's, so it has an address: a link to it opens the list with the dialog over it, and Back closes it.

```tsx
const payments = createRoute({ getParentRoute, path: "/payments", component: withRecords(lazyRouteComponent(() => import("@/features/payments"), "Payments")) });
payments.addChildren([createRoute({ getParentRoute: () => payments, path: "$payment", ...record(lazyRouteComponent(() => import("@/features/payments/payment-detail"), "PaymentDetailPage")) })]);
```

- Give the router `scrollRestoration: scrolls(() => router)`, so that the list stays where it is.
- A link from the list takes its filters along with `search`.
- Title what is in the dialog with `DetailHeader`, `PageHeader` or `Heading`, never an `h1`: the list under it has the page's.
- What a page says above everything, such as that no real money moves, goes to the `Shell` as `notices`: the dialog covers the page, so it says it again.
- `usePagePath` is the address without the record, for what depends on the page alone.
- Put `Unsaved` beside a form that is not in a `FormDialog`: it asks before the page or the dialog is left with something typed.

## Embedding a console

[Deck](https://github.com/luminyra/deck) loads each service from its own `modules/<name>/src/embed.tsx`. The service repositories supply APIs. The module's TypeScript project keeps its router and translation types isolated.

The shared app lookup searches both the display name and any part of the Ward ID. Embedded setup forms use the directory already read by Deck, and submit only the selected ID. A service-scoped selector starts from the IDs returned by that service's operator endpoint. Ward names and icons decorate those IDs. With an incomplete directory, setup forms retain manual ID entry, and an editor linking a different issuer uses manual entry for that issuer.

A console exports a `Module` (`embed`), which `defineModule` makes: `connect`, called once with where the service is and how to get a token; `View`, the console without its frame; `Home`, the body of a card on deck's first page; `Person`, what the service knows of one user, if it knows users; `apps`, those it serves, if it has any; and `refresh`, which has it read again what it knows, as after deck set an app up. deck draws them inside a `HostContext`. Each console keeps its own router, query client and texts, so its pages, `<Link to="/payments">` and `getRouteApi("/")` included, need no change.

1. **Texts.** Add `src/lib/text.ts` with `export const i18n = createInstance()`. Have `src/i18n.ts` export `texts: Texts` in place of `ready`. In every file that imports `i18next` for more than a type, import `i18n` from `lib/text` instead, by a relative path with `.ts` where Node's tests read the file.
2. **What is its own.** Move the product and the query client from `main.tsx` to `src/own.ts`, with the `Register` of TanStack Query. `main.tsx` keeps `startTheme`, `await startI18n({ name, ...texts })` and `renderConsole(<App />, { product, i18n: texts.i18n, queryClient: queryClient(expireSession) })`.
3. **The router.** Export `makeRouter = (at: RouterPlace) => createRouter({ routeTree, ...at, … })` and its type for `Register`; `app.tsx` calls it once with `createHashHistory()`. Nothing else may import a router: use `useNavigate`.
4. **The API client.** Add `connect(to: Connection)` to `lib/api.ts`, which sets the server and the source of the token in place of `config.json` and the console's own session. A console that switches its session to a ward organization does it through the connection's `actFor`, and asks ward itself with `bearer` and `ward`; without `actFor`, as where services share the session, it does not offer to. A 401 must reach the query client as an error with `status: 401`; that is how deck hears of it.
5. **The app.** If pages are of one app, tie them to the one picked in deck with `useHostApp(page, go, always)`, in the layout, and draw the page only once it returns true. `page` is the app of the open page, `""` where the page may be of one app and says none, and `null` where it has nothing to do with apps; `go` takes the page to another app; `always` says that the console has no page of every app. Leave out the console's own switcher and its filter by app when `useHost()` is there, show `Unserved` for an app that the service does not have, and give the links of the sidebar and the search the app that is picked.
6. **`src/embed.tsx`**: a default export of `defineModule({ product, texts, connect, client, router, Session, View, Home, Person, apps })`. `Session` asks the service who is signed in and hands it on through `SessionGate`; it does what `App` does after the sign-in.
7. **`Home`** is a `HomeBody`: up to three figures and, as `Todo`s, what waits for somebody, by one or two light requests, for the picked app or for all. **`Person`** is given `app`, ward's ID of the app, and `user`, ward's ID of the user, and shows a few `Section`s that link into the console. Neither has an `h1`. Two landmarks on a page may not have the same name, so call a section after what is in it.
8. **`src/embed.css`** holds `@source "./";` and the colors that only this console has, which `styles.css` then imports.
9. **The mock.** Export the service's API from `look/mock.ts` as `api`. Use the same Ward app IDs as the other modules.
10. **Registration.** Follow [Adding a console](https://github.com/luminyra/deck#adding-a-console). Vite resolves `@/` from the nearest module's TypeScript configuration.

## Motion

What appears fades in and moves a few pixels, in 120 to 200 milliseconds, by `transform` and `opacity` alone, so nothing around it shifts; a page never waits for it. All of it is in the shared parts, `styles.css` and `motion`, and none of it plays for people who ask for reduced motion. A console adds none of its own.
