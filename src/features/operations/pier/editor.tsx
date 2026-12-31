import { DataTable } from "@luminyra/console/data-table/data-table";
import { columns } from "@luminyra/console/lib/table";
import { Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { Unsaved } from "@luminyra/console/unsaved";
import { When } from "@luminyra/console/when";
import { useState, type ReactNode } from "react";

import { changes, validate, type Config, type Release } from "./control";

type Review = { title: string; description: string; label: string; body: unknown; action: "publish" | "rollback" | "kick" | "drain"; diff?: ReactNode; done?: () => void };
export type Ask = (review: Review) => void;
type Props = { zh: boolean; ask?: Ask };

function diff(base: Release, next: Config) {
  return <ul className="divide-y text-sm">{changes(base, next).map(c =>
    <li key={c.key} className="grid gap-2 break-all py-2 sm:grid-cols-[7rem_1fr_1fr]"><code>{c.key}</code><del>{c.before}</del><ins>{c.after}</ins></li>)}</ul>;
}

export function Configuration({ releases, zh, ask }: Props & { releases: Release[] }) {
  const current = releases[0];
  const [base, edit] = useState<Release>();
  const r = columns<Release>(), s = columns<Config["services"][number]>();
  const history = r.columns([
    r.accessor("revision", { header: zh ? "版本" : "Revision", cell: c => "#" + c.getValue() }),
    r.accessor("actor", { header: zh ? "操作人" : "Operator" }),
    r.accessor("at", { header: zh ? "发布时间" : "Published", cell: c => <When value={c.getValue()} /> }),
    r.accessor(v => v.services.length, { id: "routes", header: zh ? "路由" : "Routes" }),
    r.display({ id: "actions", header: zh ? "操作" : "Actions", cell: ({ row: { original: v } }) =>
      v.revision === current.revision ? (zh ? "当前" : "Current") : ask && <Button variant="outline" size="sm" onClick={() => ask({
        action: "rollback", body: { base: current.revision, revision: v.revision },
        title: (zh ? "回滚到 #" : "Roll back to #") + v.revision + "?",
        description: (zh ? "将历史路由与限流作为新版本发布，替换 #" : "Republish these routes and limits as a new revision replacing #") + current.revision,
        label: zh ? "回滚" : "Roll back", diff: diff(current, v),
      })}>{zh ? "回滚" : "Roll back"}</Button> }),
  ]);
  const routes = s.columns([
    s.accessor("name", { header: zh ? "服务名称" : "Service name" }),
    s.accessor("id", { header: zh ? "服务标识" : "Service ID" }),
    s.accessor(v => v.subject || v.name, { id: "subject", header: zh ? "NATS 主题" : "NATS subject" }),
    s.accessor("timeout_ms", { header: zh ? "超时（毫秒）" : "Timeout (ms)", cell: c => c.getValue() || (zh ? "默认 5000" : "Default 5000") }),
  ]);
  const { rate, burst, max_sessions } = current.limits;
  return <>
    <Section title={(zh ? "服务路由与限流 #" : "Routes and limits #") + current.revision}
      description={zh ? "每会话每秒速率 " + rate + " · 突发量 " + burst + " · 限流桶容量 " + max_sessions : "Rate per session per second " + rate + " · Burst " + burst + " · Bucket capacity " + max_sessions}
      action={ask && !base && <Button size="sm" onClick={() => edit(current)}>{zh ? "编辑配置" : "Edit configuration"}</Button>} flush>
      {base && ask ? <Editor base={base} current={current.revision} ask={ask} zh={zh} close={() => edit(undefined)} />
        : <DataTable columns={routes} data={current.services} rowId={v => String(v.id)} search={zh ? "搜索服务路由" : "Search service routes"} empty={zh ? "暂无路由" : "No routes."} />}
    </Section>
    <Section title={zh ? "发布记录" : "Release history"} flush>
      <DataTable columns={history} data={releases} rowId={v => String(v.revision)} />
    </Section>
  </>;
}

// A refresh may advance current, but must never rebase an open editor silently.
function Editor({ base, current, ask, zh, close }: { base: Release; current: number; ask: Ask; zh: boolean; close: () => void }) {
  const [services, setServices] = useState(base.services);
  const [limits, setLimits] = useState(base.limits);
  const config = { services, limits };
  const invalid = current !== base.revision
    ? (zh ? "已有新版本，请取消后重新编辑。" : "A newer revision is available. Cancel and reopen the editor.")
    : validate(config, zh);
  const number = (n: number) => Number.isNaN(n) ? "" : n;
  const fields = { rate: zh ? "每秒速率" : "Rate per second", burst: zh ? "突发量" : "Burst", max_sessions: zh ? "限流桶容量" : "Bucket capacity" };
  return <div className="grid gap-4 p-4 text-sm">
    <Unsaved dirty={changes(base, config).length > 0} />
    <p>{zh ? "速率为 0 时不限流，突发量 0 等效于 1。服务标识是命令高 16 位。主题不含 RPC 前缀，留空使用服务名。超时 0 使用默认 5000 毫秒。" : "Rate 0 disables limiting. Burst 0 means 1. The service ID is the command’s high 16 bits. Omit the RPC prefix. An empty subject uses the name. Timeout 0 means 5000 ms."}</p>
    <div className="grid gap-3 sm:grid-cols-3">
      {(Object.keys(fields) as (keyof typeof fields)[]).map(key => <label key={key}>{fields[key]}
        <Input type="number" min={key === "max_sessions" ? 1 : 0} step={key === "rate" ? "any" : 1} value={number(limits[key])}
          onChange={e => setLimits({ ...limits, [key]: e.target.valueAsNumber })} />
      </label>)}
    </div>
    {services.map((s, i) => {
      const update = (patch: Partial<typeof s>) => setServices(services.map((v, j) => j === i ? { ...v, ...patch } : v));
      return <div key={i} className="grid items-end gap-3 border-t pt-3 sm:grid-cols-2 xl:grid-cols-[6rem_1fr_1fr_8rem_auto]">
        <label>{zh ? "服务标识" : "Service ID"}<Input type="number" min={1} max={65535} value={number(s.id)} onChange={e => update({ id: e.target.valueAsNumber })} /></label>
        <label>{zh ? "服务名称" : "Service name"}<Input value={s.name} onChange={e => update({ name: e.target.value })} /></label>
        <label>{zh ? "NATS 主题" : "NATS subject"}<Input value={s.subject} onChange={e => update({ subject: e.target.value })} /></label>
        <label>{zh ? "超时（毫秒）" : "Timeout (ms)"}<Input type="number" min={0} value={number(s.timeout_ms)} onChange={e => update({ timeout_ms: e.target.valueAsNumber })} /></label>
        <Button variant="outline" onClick={() => setServices(services.filter((_, j) => i !== j))}>{zh ? "移除" : "Remove"}</Button>
      </div>;
    })}
    {invalid && <p role="alert" className="text-destructive">{invalid}</p>}
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => setServices([...services, { id: NaN, name: "", subject: "", timeout_ms: 0 }])}>{zh ? "添加路由" : "Add route"}</Button>
      <Button variant="outline" onClick={close}>{zh ? "取消" : "Cancel"}</Button>
      <Button disabled={!!invalid || changes(base, config).length === 0} onClick={() => ask({
        action: "publish", body: { base: base.revision, ...config }, title: zh ? "发布路由与限流？" : "Publish routes and limits?",
        description: (zh ? "确认相对于以下版本的变更 #" : "Review changes from #") + base.revision, label: zh ? "发布" : "Publish", diff: diff(base, config), done: close,
      })}>{zh ? "检查变更" : "Review changes"}</Button>
    </div>
  </div>;
}
