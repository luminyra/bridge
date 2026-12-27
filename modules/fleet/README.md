# Fleet in Deck

Open `#/fleet` to manage agents. Set `FLEET_SERVER` to the Fleet service root in the Deck deployment. Configure Fleet to trust the Ward issuer and operator app and grant operators the `fleet_admin` role in that app. When using a separate app for Fleet, set `FLEET_APP` to its ID. Never put a local Fleet admin token in the browser.

Selecting an agent updates the URL to `#/fleet?agent=<id>`. A missing agent leaves the selection empty. When enabled, Crew opens the assigned worker, Atoll opens the lease, and Isle opens the running container for that lease. Each destination independently checks access. A lease outside the current identity's visible list does not select another container.

From the Deck root, run `pnpm look` to explore the dashboard using in-memory examples. To test the page under Deck's shared Ward session, install Playwright Chromium and run `node --test "modules/fleet/test/console.browser.mjs"`. The test uses a simulated Fleet API and covers editing, process controls, tasks, events, placement, metrics and deletion.

## Crew workers and Atoll templates

The operator dashboard refreshes the worker list every five seconds. Each row shows the last contact, current load, concurrent agent limit, and advertised models and templates. The count of free slots includes all online workers. The editor shows which workers match the selected model and template.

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
