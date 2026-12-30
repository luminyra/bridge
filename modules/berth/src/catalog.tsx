import { useHost } from "@luminyra/console/embed";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { StateBar, type StatePart } from "@luminyra/console/charts/state-bar";
import { Button } from "@luminyra/console/ui/button";
import { Checkbox } from "@luminyra/console/ui/checkbox";
import { Disclosure } from "@luminyra/console/ui/disclosure";
import { Input } from "@luminyra/console/ui/input";
import { Textarea } from "@luminyra/console/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@luminyra/console/ui/dialog";
import { ArrowUpRight, Ban, Box, CircleCheck, ClipboardCheck, Cloud, KeyRound, Layers, Search, Settings2, ShieldCheck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { authorizationURL, BerthError, canManageInstall, managedOrganization, segment, type Identity, type Install, type Plugin, type Tool, type Version } from "./api";
import { State, useRead, useAction, useText, useAPI, usePermission, panel, row, muted, jsonObject } from "./shared";

const permissionIcons: Record<string, ReactNode> = {
  PERMISSION_UNSPECIFIED: <Layers />,
  PERMISSION_ALLOW: <CircleCheck />,
  PERMISSION_ASK: <ClipboardCheck />,
  PERMISSION_DENY: <Ban />,
};

export function Catalog({ installed, me }: { installed: boolean; me?: Identity }) {
  const t = useText(),
    market = useRead<{ plugins?: Plugin[] }>("plugins"),
    list = useRead<{ installs?: Install[] }>("installs");
  const [search, setSearch] = useState(""),
    [selected, select] = useState("");
  const plugins = market.data?.plugins ?? [],
    installs = list.data?.installs ?? [];
  const cards = installed
    ? installs.map((i) => ({ key: i.id, id: i.pluginId, plugin: plugins.find((p) => p.id === i.pluginId), install: i }))
    : plugins.map((p) => ({ key: p.id, id: p.id, plugin: p, install: undefined }));
  const filtered = cards.filter(({ plugin: p, id }) =>
    [id, p?.name, p?.summary, p?.package, ...Object.values(p?.summaries ?? {})].join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  );
  const active = cards.find((c) => c.key === selected);
  const chartTitle = installed ? t("安装启用状态", "Installation status") : t("插件运行方式", "Plugin runtimes");
  const source = installed ? list : market;
  const counts: StatePart[] = installed ? [
    { key: "enabled", label: t("已启用", "Enabled"), count: filtered.filter(c => c.install?.enabled).length, tone: "ok" },
    { key: "disabled", label: t("已停用", "Disabled"), count: filtered.filter(c => !c.install?.enabled).length, tone: "off" },
  ] : [
    { key: "hosted", label: t("托管", "Hosted"), count: filtered.filter(c => c.plugin?.runtime === "RUNTIME_HOSTED").length, tone: "info", icon: Box },
    { key: "remote", label: t("远程", "Remote"), count: filtered.filter(c => c.plugin?.runtime === "RUNTIME_REMOTE").length, tone: "ok", icon: Cloud },
    { key: "unknown", label: t("未注明", "Unspecified"), count: filtered.filter(c => !["RUNTIME_HOSTED", "RUNTIME_REMOTE"].includes(c.plugin?.runtime ?? "")).length, tone: "off" },
  ];
  return (
    <>
      <div className={row}>
        <div className="relative w-full sm:max-w-sm">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            className="pl-9"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={t("搜索插件", "Search plugins")}
            placeholder={t("按名称、包名或描述搜索…", "Search by name, package or summary…")}
          />
        </div>
        <span className={muted}>
          {filtered.length} {t("个插件", "plugins")}
        </span>
      </div>
      <State query={market} empty={!installed && !filtered.length} />
      <State query={list} empty={installed && !filtered.length} />
      {source.isSuccess && !(search.trim() && market.error) && filtered.length > 0 && <section className={panel} aria-label={chartTitle}>
        <h2 className="font-semibold">{chartTitle}</h2>
        <StateBar parts={counts} label={chartTitle} />
      </section>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map(({ key, id, plugin: p, install: i }) => {
          const Icon = p?.runtime === "RUNTIME_REMOTE" ? Cloud : Box;
          const summary = p?.summaries?.[t("zh", "en")] || p?.summaries?.[t("zh-CN", "en-US")] || p?.summary;
          return (
            <section key={key} className={panel + " grid-rows-[auto_1fr_auto] transition-colors hover:border-primary/35"}>
              <div className={row}>
                <div className="rounded-xl bg-primary/10 p-2.5 text-primary">
                  <Icon size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold">{p?.name || id}</h2>
                  <p className={muted}>
                    {id} · {i?.version || p?.latestVersion}
                  </p>
                </div>
                {i ? (
                  <span className={i.enabled ? "text-xs text-emerald-700 dark:text-emerald-400" : muted}>
                    {i.enabled ? t("已启用", "Enabled") : t("已停用", "Disabled")}
                  </span>
                ) : (
                  installs.some((x) => x.pluginId === id) && <span className={muted}>{t("已安装", "Installed")}</span>
                )}
              </div>
              <p className="line-clamp-3 flex-1 leading-relaxed text-muted-foreground">{summary || p?.package || i?.ownerId || id}</p>
              <div className={row + " mt-auto border-t pt-3"}>
                <span className={muted}>
                  {i
                    ? i.scope === "SCOPE_ORG"
                      ? t("组织", "Organization")
                      : t("个人", "Personal")
                    : Icon === Cloud
                      ? t("远程", "Remote")
                      : p?.runtime === "RUNTIME_HOSTED" ? t("托管", "Hosted") : t("未注明", "Unspecified")}{" "}
                  {p?.kind}
                </span>
                <Button variant="outline" className="ml-auto" size="sm" onClick={() => select(key)}>
                  {i ? <Settings2 /> : <ArrowUpRight />}
                  {i ? t("管理", "Manage") : t("查看详情", "Details")}
                </Button>
              </div>
            </section>
          );
        })}
      </div>
      {active && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) select("");
          }}
        >
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{active.plugin?.name || active.id}</DialogTitle>
              <DialogDescription>
                {active.id} · {active.install?.version || active.plugin?.latestVersion}
              </DialogDescription>
            </DialogHeader>
            <Details key={active.key} id={active.id} install={active.install} installs={installs} me={me} close={() => select("")} />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

export function Manifest({ version: v }: { version: Version }) {
  const t = useText();
  const items = [
    [t("工具", "Tools"), v.tools?.map((x) => x.name)],
    [t("权限", "Permissions"), v.permissions],
    [t("网络访问", "Network"), v.network],
    [t("凭据", "Credentials"), v.credentials?.map((x) => (x.label || x.name) + (x.required ? " *" : ""))],
    [t("页面", "Pages"), v.pages?.map((x) => x.title || x.id)],
    [t("订阅事件", "Events"), v.events],
  ] as const;
  return (
    <dl className="grid gap-2 rounded-lg bg-muted/60 p-3 text-sm wrap-anywhere">
      {items.map(([label, values]) =>
        values?.length ? (
          <div key={label} className="grid grid-cols-[7rem_1fr]">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{values.join(", ")}</dd>
          </div>
        ) : null,
      )}
      <div className="grid grid-cols-[7rem_1fr]">
        <dt className="text-muted-foreground">{t("版本", "Version")}</dt>
        <dd>{v.version}</dd>
      </div>
    </dl>
  );
}
// A background refetch must not silently retarget an open install or upgrade.
function Offer({ version, children }: { version: Version; children: ReactNode }) {
  const t = useText();
  const [reviewed, review] = useState(version.version);
  return (
    <>
      <Manifest version={version} />
      {reviewed === version.version ? children : (
        <>
          <p role="alert">{t("可用版本已变更，请重新审阅工具与权限。", "The version changed. Review the tools and permissions again.")}</p>
          <Button variant="outline" onClick={() => review(version.version)}>
            {t("已审阅", "Reviewed")} {version.version}
          </Button>
        </>
      )}
    </>
  );
}
function Details({ id, install: i, installs, me, close }: { id: string; install?: Install; installs: Install[]; me?: Identity; close: () => void }) {
  const t = useText(),
    api = useAPI(),
    detail = useRead<{ version: Version; plugin: Plugin; checksExpectedVersion?: boolean }>("plugins/" + segment(id));
  const v = detail.data?.version;
  const org = managedOrganization(me);
  const { busy, run, ask, feedback } = useAction();
  const [disabled, setDisabled] = useState(false);
  const add = (expectedVersion: string, organizationId?: string) =>
    run(async () => {
      const installed = await api.request<Install>("installs", "POST", {
        pluginId: id, scope: organizationId ? "SCOPE_ORG" : "SCOPE_USER", organizationId, disabled, expectedVersion,
      });
      if (installed.version !== expectedVersion)
        throw new Error(t("实际安装版本与审阅版本不符，请立即检查已安装插件。", "Unexpected installed version. Check your installed plugins immediately."));
      close();
    });
  const writable = !!i && canManageInstall(i, me);
  return (
    <div className="grid min-w-0 gap-4 text-sm wrap-anywhere">
      <State query={detail} />
      {i ? (
        <>
          <div className={row}>
            <span className={muted}>{i.ownerId}</span>
            {writable && (
              <>
                <Button
                  size="sm"
                  className="ml-auto"
                  variant="outline"
                  disabled={busy}
                  onClick={() => run(() => api.updateInstall(i, { enabled: !i.enabled }))}
                >
                  {i.enabled ? t("停用", "Disable") : t("启用", "Enable")}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => ask(t("卸载插件并移除凭据？", "Uninstall and remove credentials?") + " · " + i.pluginId,
                    t("卸载", "Uninstall"), async () => {
                      await api.request("installs/" + segment(i.id), "DELETE");
                      close();
                    })}
                >
                  {t("卸载", "Uninstall")}
                </Button>
              </>
            )}
          </div>
          {v && v.version !== i.version && (
            <>
              <h3>{t("市场版本", "Marketplace version")}</h3>
              <Offer version={v}>
                {writable && (
                  <Button variant="outline" disabled={busy || !!detail.error || !v.version || v.version === "latest"} onClick={() => run(() => api.updateInstall(i, { version: v.version }))}>
                    {t("切换到", "Switch to")} {v.version}
                  </Button>
                )}
              </Offer>
            </>
          )}
          {writable && !detail.isPending && <Credentials i={i} version={v?.version === i.version ? v : undefined} />}
          <Tools i={i} writable={writable} />
          {writable && <Options key={i.id} i={i} />}
        </>
      ) : (
        v && (
          <>
            <p>{detail.data?.plugin?.summary}</p>
            <Offer version={v}>
              {!detail.data?.checksExpectedVersion && (
                <p role="alert">{t("请先升级插件服务，以确保只安装已审阅的版本。", "Upgrade Berth before installing to ensure only the reviewed version is installed.")}</p>
              )}
              <p className={muted}>
                {t("新安装的插件默认对当前范围内的智能体开放。若只授权特定机器，请勾选下方选项，再到「已安装」调整授权后启用。",
                  "New plugins are available to agents in the selected scope by default. To restrict access, install disabled and configure agent access before enabling.")}
              </p>
              <label className={row}>
                <Checkbox checked={disabled} onCheckedChange={setDisabled} />
                {t("安装后保持停用", "Install disabled")}
              </label>
              <div className={row}>
                {[undefined, ...(org ? [org] : [])].map((o) => {
                  const exists = installs.some((x) => x.pluginId === id && x.scope === (o ? "SCOPE_ORG" : "SCOPE_USER"));
                  return (
                    <Button key={o || "personal"} variant={o ? "outline" : "default"}
                      disabled={busy || exists || !!detail.error || !v.version || !detail.data?.checksExpectedVersion} onClick={() => add(v.version, o)}>
                      {o ? t("组织", "Organization") : t("个人", "Personal")} · {exists ? t("已安装", "Installed") : t("安装", "Install")}
                    </Button>
                  );
                })}
              </div>
            </Offer>
          </>
        )
      )}
      {feedback}
    </div>
  );
}
function Tools({ i, writable }: { i: Install; writable: boolean }) {
  const t = useText(),
    api = useAPI(),
    permissions = usePermission(),
    { run, busy, feedback } = useAction();
  const query = useRead<{ tools?: Tool[] }>("installs/" + segment(i.id) + "/tools");
  return (
    <section className="grid gap-3 border-t pt-4">
      <h3 className={row + " font-medium"}>
        <ShieldCheck size={16} />
        {t("工具权限", "Tool permissions")}
      </h3>
      <State query={query} empty={!query.data?.tools?.length} />
      {query.data?.tools?.map((tool) => {
        const name = tool.name.replace(i.pluginId + "__", "");
        return (
          <div className={row} key={name}>
            <div className="min-w-0 flex-1">
              <strong>{name}</strong>
              <p className={muted}>{tool.description}</p>
              <p className={muted}>
                {t("实际权限", "Effective")} · {permissions[tool.permission] || "—"}
              </p>
            </div>
            {writable && (
              <SelectDropdown className="w-auto" aria-label={tool.name} disabled={busy}
                value={i.toolPermissions?.[name] || "PERMISSION_UNSPECIFIED"}
                items={Object.entries(permissions).map(([value, label]) => ({ value, icon: permissionIcons[value], label }))}
                onChange={(value) => void run(() => api.updateInstall(i, { toolPermissions: { [name]: value } }))} />
            )}
          </div>
        );
      })}
      {feedback}
    </section>
  );
}
function Credentials({ i, version }: { i: Install; version?: Version }) {
  const t = useText(),
    api = useAPI(),
    host = useHost()!,
    { run, busy, ask, feedback } = useAction(),
    path = "installs/" + segment(i.id);
  const specs = version?.credentials ?? [];
  const names = [...new Set([...specs.filter((x) => x.kind !== "oauth2").map((x) => x.name), ...(i.credentials ?? []).filter((x) => x !== "oauth")])];
  const remove = (name: string) => {
    ask(t("确认移除凭据？", "Remove credential?") + " · " + name, name === "oauth" ? t("解除授权", "Disconnect") : t("删除", "Delete"),
      () => api.request(path + "/credentials/" + segment(name), "DELETE"));
  };
  const signed = i.auth === "AUTH_STATE_SIGNED_IN",
    oauth = signed || i.auth === "AUTH_STATE_REQUIRED";
  if (version && !names.length && !oauth) return null;
  return (
    <section className="grid gap-3 border-t pt-4">
      <h3 className={row + " font-medium"}>
        <KeyRound size={16} />
        {t("凭据与授权", "Credentials & authorization")}
      </h3>
      {oauth && (
        <div className={row}>
          <span>{signed ? t("已授权", "Connected") : t("需要授权", "Authorization required")}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const result = await api.request<{ authorizationUrl: string }>(path + ":authorize", "POST", {
                  returnUrl: location.origin + location.pathname + "#" + host.base + "/installs",
                });
                location.assign(authorizationURL(result.authorizationUrl));
              })
            }
          >
            OAuth <ArrowUpRight />
          </Button>
          {signed && (
            <Button size="sm" variant="quietDanger" disabled={busy} onClick={() => remove("oauth")}>
              {t("解除授权", "Disconnect")}
            </Button>
          )}
        </div>
      )}
      {[...names, ...(!version ? [""] : [])].map((name) => {
        const saved = i.credentials?.includes(name),
          spec = specs.find((x) => x.name === name);
        return (
          <form
            key={name}
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                data = new FormData(form);
              form.reset();
              void run(() => api.request(path + "/credentials/" + segment(name || String(data.get("name"))), "PUT", { value: data.get("secret") }));
            }}
          >
            {name ? (
              <span>
                {spec?.label || name}
                {spec?.required ? " *" : ""} · {saved ? t("已配置", "Configured") : t("未配置", "Missing")}
              </span>
            ) : (
              <Input name="name" required placeholder={t("凭据名", "Credential name")} aria-label={t("凭据名", "Credential name")} />
            )}
            <div className={row}>
              <Input
                className="min-w-32 flex-1"
                type="password"
                autoComplete="new-password"
                name="secret"
                required
                aria-label={name || t("凭据值", "Secret")}
                placeholder={t("输入新凭据", "New secret")}
              />
              <Button type="submit" size="sm" disabled={busy}>
                {t("保存", "Save")}
              </Button>
              {saved && (
                <Button type="button" size="sm" variant="quietDanger" disabled={busy} onClick={() => remove(name)}>
                  {t("删除", "Delete")}
                </Button>
              )}
            </div>
          </form>
        );
      })}
      {feedback}
    </section>
  );
}
function Options({ i }: { i: Install }) {
  const t = useText(),
    api = useAPI(),
    { run, busy, feedback, error, clearFeedback } = useAction();
  // Keep uncontrolled input values and their original revision together.
  const [base, setBase] = useState<Install>();
  const original = base ?? i;
  const changed = original.revision !== i.revision;
  const conflict = changed || (error instanceof BerthError && error.status === 409);
  return (
    <form
      key={original.revision}
      className="grid gap-3 border-t pt-4"
      onChange={() => {
        if (!base) setBase(i);
        if (!conflict) clearFeedback();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (conflict || busy) return;
        const data = new FormData(e.currentTarget);
        setBase(original);
        void run(async () => {
          const agents = jsonObject(String(data.get("agents")));
          if (Object.values(agents).some((v) => typeof v !== "boolean"))
            throw new Error(t("智能体开关值只能为 true 或 false", "Agent overrides must be boolean"));
          await api.updateInstall(original, {
            options: jsonObject(String(data.get("options"))),
            agentsDefault: data.has("default"),
            agents,
            clearAgents: Object.keys(original.agents ?? {}).filter((k) => !Object.hasOwn(agents, k)),
          });
        }).then((saved) => {
          if (saved) setBase(undefined);
        });
      }}
    >
      <label>
        {t("插件设置", "Plugin settings")} · JSON
        <Textarea className="mt-2 font-mono" name="options" disabled={busy} defaultValue={JSON.stringify(original.options ?? {}, null, 2)} />
      </label>
      <label className={row}>
        <Checkbox name="default" disabled={busy} defaultChecked={original.agentsDefault} />
        {t("默认允许智能体使用", "Enable for agents by default")}
      </label>
      <label>
        {t("智能体单独开关", "Agent overrides")} · {'{ "agentId": true }'}
        <Textarea className="mt-2 font-mono" name="agents" disabled={busy} defaultValue={JSON.stringify(original.agents ?? {}, null, 2)} />
      </label>
      <Button type="submit" disabled={busy || conflict}>
        {t("保存设置", "Save settings")}
      </Button>
      {!busy && conflict ? (
        <>
          <p role="alert" className="text-destructive">
            {t("设置已被修改。草稿已保留，请先复制需要的内容，再重新加载。", "Settings changed. Your draft is preserved. Copy any edits you want to keep before reloading.")}
          </p>
          {changed ? (
            <>
              <Disclosure summary={<>{t("查看服务器设置", "View server settings")} · {i.revision}</>}>
                <pre className="overflow-auto rounded-lg bg-muted p-3 text-xs">{JSON.stringify({
                  options: i.options ?? {}, agents: i.agents ?? {}, agentsDefault: i.agentsDefault,
                }, null, 2)}</pre>
              </Disclosure>
              <Button type="button" variant="outline" onClick={() => { setBase(undefined); clearFeedback(); }}>
                {t("放弃草稿并重新加载", "Discard draft and reload")}
              </Button>
            </>
          ) : (
            <Button type="button" variant="outline" onClick={() => void api.refresh()}>{t("重试读取最新设置", "Retry loading settings")}</Button>
          )}
        </>
      ) : feedback}
    </form>
  );
}
