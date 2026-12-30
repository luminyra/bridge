import { Button } from "@luminyra/console/ui/button";
import { ServerCog, ShieldCheck, Trash2 } from "lucide-react";
import { type HostedStatus } from "./api";
import { State, useAction, useAPI, useRead, useText, panel, row, muted } from "./shared";

function value(value: unknown) {
  return value === undefined || value === null || value === "" ? "—" : String(value);
}

type Text = ReturnType<typeof useText>;
type Translation = readonly [string, string];

const hostedModes: Record<string, Translation> = {
  process: ["进程模式", "Process mode"],
  isle: ["容器隔离", "Isle isolation"],
  off: ["已停用", "Disabled"],
};

const isolationModes: Record<string, Translation> = {
  shared: ["共享", "Shared"],
  isolated: ["隔离", "Isolated"],
  none: ["无隔离", "None"],
  process: ["进程模式", "Process mode"],
  isle: ["容器隔离", "Isle isolation"],
};

const networkPolicies: Record<string, Translation> = {
  allow: ["允许", "Allow"],
  deny: ["禁止", "Deny"],
  none: ["无网络", "None"],
  host: ["宿主机网络", "Host"],
  shared: ["共享网络", "Shared"],
  isolated: ["隔离网络", "Isolated"],
};

function translatedValue(t: Text, raw: unknown, labels: Record<string, Translation>) {
  const text = value(raw);
  const translation = labels[text];
  return translation ? t(...translation) : text;
}

function Metric({ label, value: amount }: { label: string; value: unknown }) {
  return (
    <div className="rounded-lg border bg-muted/30 p-3">
      <div className={muted}>{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{value(amount)}</div>
    </div>
  );
}

export function Hosted() {
  const t = useText();
  const api = useAPI();
  const query = useRead<HostedStatus>("console/hosted");
  const action = useAction();
  const status = query.data;
  const shared = status?.shared;
  const reap = () => api.reapHosted().then((result) => {
    const local = result.local_cells ?? 0;
    const remote = result.shared_cells ?? 0;
    return `${t("已回收", "Reaped")} ${local + remote} ${t("个闲置运行单元", "idle cells")}`;
  });
  return (
    <>
      <State query={query} />
      {status && (
        <>
          <section className={panel}>
            <div className={row}>
              <ServerCog size={18} />
              <h2 className="font-semibold">{t("运行环境", "Hosted runtime")}</h2>
              <span className="ml-auto rounded-md bg-muted px-2 py-1 text-xs">{translatedValue(t, status.mode, hostedModes)}</span>
            </div>
            {status.mode === "process" && (
              <p role="status" className="text-amber-700 dark:text-amber-300">
                {t("进程模式共享宿主机内核、网络和文件系统，仅适用于开发或受信插件。", "Process mode shares the host kernel, network and filesystem. Use it only for development or trusted plugins.")}
              </p>
            )}
            {status.mode === "isle" && (
              <p role="status" className="text-emerald-700 dark:text-emerald-300">
                {t("插件运行在容器隔离环境中。", "Plugins run in an Isle-isolated environment.")}
              </p>
            )}
            {status.mode === "off" && (
      <p role="status" className={muted}>{t("托管插件已停用。", "Hosted plugins are disabled.")}</p>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric label={t("隔离", "Isolation")} value={translatedValue(t, status.isolation, isolationModes)} />
              <Metric label={t("网络策略", "Network policy")} value={translatedValue(t, status.network, networkPolicies)} />
              <Metric label={t("最大运行单元", "Max cells")} value={status.max_cells} />
              <Metric label={t("闲置超时", "Idle timeout")} value={`${status.idle_seconds ?? 0}s`} />
              <Metric label={t("本地运行单元", "Local cells")} value={status.local_cells} />
              <Metric label={t("活动调用", "Active calls")} value={status.active_calls} />
            </div>
          </section>
          {shared && (
            <section className={panel}>
              <div className={row}>
                <ShieldCheck size={18} />
                <h2 className="font-semibold">{t("共享运行单元缓存", "Shared cell cache")}</h2>
                <span className={shared.healthy ? "ml-auto text-emerald-600" : "ml-auto text-destructive"}>
                  {shared.healthy ? t("健康", "Healthy") : t("异常", "Unhealthy")}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Metric label={t("运行单元", "Cells")} value={shared.cells} />
                <Metric label={t("实例", "Instances")} value={shared.instances} />
                <Metric label={t("繁忙运行单元", "Busy cells")} value={shared.busy_cells} />
                <Metric label={t("活动任务", "Active jobs")} value={shared.jobs} />
              </div>
            </section>
          )}
          <section className={panel}>
            <div className={row}>
              <Trash2 size={18} />
              <h2 className="font-semibold">{t("闲置回收", "Idle cell cleanup")}</h2>
            </div>
            <p className={muted}>
              {t("只回收已超时且没有活动调用的运行单元，不会中断正在执行的任务。", "Only expired cells without active calls are reaped. Running tasks are left untouched.")}
            </p>
            <div className={row}>
              <Button variant="outline" disabled={action.busy || status.mode === "off"}
                onClick={() => action.ask(t("只回收闲置运行单元，继续？", "Reap idle cells only?"), t("回收", "Reap"), reap, t("回收完成", "Cleanup complete"))}>
                <Trash2 />{t("回收闲置运行单元", "Reap idle cells")}
              </Button>
              {action.feedback}
            </div>
          </section>
        </>
      )}
    </>
  );
}
