# Fleet in Deck

Open `#/fleet` for the operations overview. It reports fleet-wide activity, offline workers and failed agents. The Agent directory, Execution nodes, Task history and Audit log are separate pages in the same workspace. Set `FLEET_SERVER` to the Fleet service root in the Deck deployment. Configure Fleet to trust the Ward issuer and operator app and grant operators the `fleet_admin` role in that app. When using a separate app for Fleet, set `FLEET_APP` to its ID. Never put a local Fleet admin token in the browser.

The directory at `#/fleet/agents` keeps its search, state filter and page in the URL. Open `#/fleet/agents?agent=<id>` for runtime information, recent events and resource samples. Old `#/fleet?agent=<id>` bookmarks are redirected to the same agent. A missing agent shows an unavailable message. When enabled, Crew opens the assigned worker, Atoll opens the lease, and Isle opens the running container for that lease. Each destination independently checks access. A lease outside the current identity's visible list does not select another container.

From the Deck root, run `pnpm look` to explore the dashboard using in-memory examples. To test the page under Deck's shared Ward session, install Playwright Chromium and run `node --test "modules/fleet/test/console.browser.mjs"`. The test uses a simulated Fleet API and covers editing, process controls, tasks, events, placement, metrics and deletion.

Select eligible agents on the current page or preview all matches across pages. Worker details restrict batch stops to that worker's assignments. Check the count and confirm within 60 seconds. Fleet freezes the selection and checks each agent again before dispatch. The hub queues up to eight batches including the active one, with at most 10,000 agents per batch and 16 operations in flight. Closing Deck after acceptance leaves the batch running. Older servers without `info.batches` use page selection and up to four concurrent requests from Deck.

Inspect progress and paged failures in the recent batches list. Cancel to stop further dispatch and let in-flight operations finish. Retry previews only recorded failures that are still eligible. The hub keeps the last 20 batches and saves progress every 256 results and at completion. After a restart, check actual agent state and audit records for unconfirmed operations. Interrupted batches do not resume automatically. A completed batch can include failures and does not indicate whether model tasks succeeded.

The list shows 20 agents per page. Search matches the whole catalog by name, ID, model, workspace, status, node, template or sandbox ID. The overview and home totals always cover the whole catalog. A deep link loads its agent directly, including agents outside the current page. A current Fleet server applies the exact status filter before pagination and echoes the selected status. If a paged server does not confirm that filter, Deck prompts the operator to clear it or upgrade Fleet. Legacy servers returning the full array remain searchable and filterable locally. In Look, search for “离线巡检 22” to find a second-page agent from the first page.

## Task history and audit log

Open `#/fleet/tasks` for tasks submitted to managed agents, or `#/fleet/audit` for recorded management actions. Each Agent detail links to both pages with its ID selected. These reads use the existing Fleet operator session. Upgrade Fleet before using them against a live instance. An older API or an unavailable record store displays an explicit status on the page.

Task history shows the recorded Agent name and model, start time, final state and end time when known. Recovery may mark a task as interrupted without an exact end time. Older prompts that were never recorded are not reconstructed from recent events. The task records do not contain prompts or model responses.

The audit log filters by exact Agent ID, actor ID, action and outcome. On local file storage it covers activity recorded since the upgrade. PostgreSQL installations can also display previously persisted, supported Wake actions. A successful submit action means the request was accepted. The task page shows its eventual result. Neither page displays credentials or tool arguments.

Submitting filters preserves them in the URL. Next and Previous traverse the backend cursor in groups of 20. Refresh re-reads the head of the query. Neither history page polls in the background. The Look preview supplies example rows and records simulated lifecycle actions in memory only.

## Crew workers and Atoll templates

Open `#/fleet/nodes` for the worker inventory. Fleet refreshes it every five seconds. A worker detail shows last contact, load, capacity, advertised models and templates. Current Fleet servers filter by exact assigned worker ID before pagination. On older servers, Deck checks the reported worker ID within paginated candidates.

On a worker detail, pause new placements, resume them, set a capacity limit or reset it to the registered capacity. These controls apply to automatic and pinned starts. They leave reserved and running agents alone. The separate shared task concurrency is reported by the worker and is read-only. Startup failures include timeouts after reservation. When `admission.persistent` is true, pause and capacity settings survive hub restarts by worker ID. Counters reset on restart. Check saved settings before reusing a worker ID.

When authorized, the detail also shows outstanding Crew commands. A command opens matching recent Tide transitions inside Fleet. Independent Crew and Tide consoles remain available. Each optional service uses its own Deck configuration and Ward session. The count of free slots includes all online workers. The editor shows which workers match the selected model and template.

Choose the local machine, a specific online Crew worker, or automatic remote placement. A plain local workspace is an absolute path. A plain remote workspace is relative to the worker root and must already exist wherever the task can run. Automatic placement chooses a matching worker at launch, so a restart may select another host.

The editor remembers each target’s workspace until you close it, including when switching to a sandbox and back. Stopped agents using a plain workspace can retain their configured offline worker while you rename them or clear the Berth binding. Starting one requires an available worker.

Selecting an Atoll template replaces the workspace field with a description of the ephemeral sandbox. Tools work under /work and no host files are uploaded. Stopping or restarting requests sandbox release. Save results before doing either. The process charts cover the Agent on its execution node and exclude sandbox containers. Open the event list for placement and lease events.

## Resource readings

The storage label describes the Crew and Tide scheduler backend reported by Fleet. It does not imply that conversation content or chart history is stored in PostgreSQL.

The overview totals Agent process trees and Atoll workloads separately. The workload excludes the network sidecar. CPU uses 100% per logical core. Container memory is the working set, while the process tree reports RSS. The container charts show CPU and memory limits when known, with the PID count and cumulative block device reads and writes below.

When a running sandbox has no container reading or its reading is over 15 seconds old, the overview withholds both container totals. When only CPU is pending, memory remains visible. Missing samples break the chart line. The last valid readings of stopped agents remain in their historical charts.

The Deck home card polls every 30 seconds. The Fleet page polls the list every 2.5 seconds and the selected detail every 2 seconds while visible. Only agents with a PID contribute to resource totals. A dash marks incomplete samples. The charts show retained samples in order, including the last recorded measurements for stopped processes. They do not extrapolate between sampling intervals.

## Berth access

When Deck has Berth configured, set the optional `berthMachineId` to the Agent’s public Ward machine ID (`machine_<uuid>`) when creating or editing a stopped Agent. Open **插件与工具** in the detail view. The panel uses the Berth session and lists the signed-in user's installs. Granting or disabling access writes only the selected Ward machine ID in the install's machine switches, with the current revision. A globally disabled plugin must be enabled in Berth. Changing or clearing a machine ID in Fleet leaves existing permissions in Berth intact. Expand an install to see tool names and effective permissions.

The panel filters the latest 100 pending calls returned by Berth by caller ID. Check the arguments before confirming approval, which runs the tool immediately. The access switch only applies to callers authenticated to Berth MCP with the matching machine ID. Run fleet enroll on the execution host and configure FLEET_BERTH_URL and FLEET_BERTH_ISSUER to connect the agent. Restart remote workers after enrollment to advertise the new binding. Pending calls resume from a machine-scoped receipt. Deck shows status events and never receives the signing key.
