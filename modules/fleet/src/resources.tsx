import { useText } from "./text";
import type { Agent, Sample } from "./api";

export const MiB = 1024 ** 2;
export const stale = (at: string, limit = 15000) => !(Math.abs(Date.now() - Date.parse(at)) <= limit);

const time = (at: string) => new Date(at).toLocaleTimeString(document.documentElement.lang, { hour12: false });

function bytes(n: number) {
  if (n < 1024) return n + " B";
  if (n < MiB) return (n / 1024).toFixed(1) + " KiB";
  if (n < 1024 * MiB) return (n / MiB).toFixed(1) + " MiB";
  return (n / (1024 * MiB)).toFixed(1) + " GiB";
}

type Reading = { at: string; value?: number | null };
type Chart = { title: string; data: Reading[]; unit: "%" | "MiB"; limit?: string; expired?: boolean };

function History({ title, data, unit, limit, expired }: Chart) {
  const t = useText();
  const max = Math.max(...data.map((r) => r.value ?? 0), 0);
  const color = unit === "%" ? "var(--lm-brand)" : "var(--lm-ok)";
  const last = data.at(-1);
  const start = data.length ? Date.parse(data[0].at) : 0;
  const span = last ? Math.max(1, Date.parse(last.at) - start) : 1;
  // A missing reading breaks the trace. Connecting across a gap suggests a measurement we did not receive.
  const lines: string[][] = [];
  let prev: number | undefined;
  for (const r of data) {
    if (r.value == null) {
      prev = undefined;
      continue;
    }
    const at = Date.parse(r.at);
    if (prev === undefined || at - prev > 15000) lines.push([]);
    lines.at(-1)!.push([((at - start) * 320) / span, 65 - (r.value * 60) / Math.max(max, 1)].join(","));
    prev = at;
  }
  return (
    <figure className="min-w-0 rounded-lg border p-3">
      <figcaption className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
        <span>{title}</span>
        <span>
          {t("峰值", "Peak")} {lines.length ? max.toFixed(1) : "—"} {unit}
        </span>
      </figcaption>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-1 tabular-nums">
        <span className="text-xl font-semibold">
          {expired ? "—" : (last?.value?.toFixed(1) ?? "—")} <span className="text-xs font-normal">{unit}</span>
        </span>
        {limit && <span className="text-xs text-muted-foreground">{t("上限", "Limit")} {limit}</span>}
      </div>
      {last && lines.length ? (
        <>
          <svg
            className="my-1 h-16 w-full overflow-visible"
            viewBox="0 0 320 70"
            role="img"
            aria-label={title + t("历史趋势", " history")}
            preserveAspectRatio="none"
          >
            <path d="M0 5H320M0 35H320M0 65H320" stroke="var(--border)" fill="none" strokeDasharray="4 3" />
            {lines.map((points, i) => {
              const end = points.at(-1)!.split(",");
              return (
                <g key={i}>
                  <polygon points={[points[0].split(",")[0] + ",65", ...points, end[0] + ",65"].join(" ")} fill={color} opacity=".09" />
                  <polyline points={points.join(" ")} stroke={color} fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                  <circle cx={end[0]} cy={end[1]} r="3" fill={color} />
                </g>
              );
            })}
          </svg>
          <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
            <time dateTime={data[0].at}>{time(data[0].at)}</time>
            <time dateTime={last.at}>{time(last.at)}</time>
          </div>
        </>
      ) : (
        <p className="py-6 text-center text-muted-foreground">{last && limit && unit === "%" ? t("等待下一次采样", "Waiting for the next sample") : t("暂无采样", "No samples yet")}</p>
      )}
    </figure>
  );
}

function Container({ samples, offline }: { samples: Sample[]; offline: boolean }) {
  const t = useText();
  const data: { at: string; cpu?: number | null; memory?: number }[] = [];
  for (const s of samples) {
    if (s.container && data.at(-1)?.memory != null && data.at(-1)?.at === s.container.at) continue;
    data.push(s.container ?? { at: s.at });
  }
  const measured = samples.findLast((s) => s.container)?.container;
  const latest = samples.at(-1)?.container;
  const expired = !offline && !!latest && stale(latest.at);
  const current = !expired ? latest : undefined;
  const status = offline ? t("历史采样", "Historical samples") : expired ? t("采样已过期", "Stale sample") : !latest ? t("暂无容器采样", "No container samples") : latest.cpu == null ? t("CPU 待计算", "Waiting for CPU usage") : t("采样正常", "Current");
  return (
    <section aria-label={t("Atoll 工作容器", "Atoll work container")} className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t("Atoll 工作容器", "Atoll work container")}</h3>
        <span className="text-xs text-muted-foreground">
          <span role="status" className={!offline && (expired || !latest) ? "text-foreground font-medium" : undefined}>
            {status}
          </span>
          {measured && t(" · 最近采样 ", " · Last sample ") + time(measured.at)}
        </span>
      </div>
      <p className="mt-1 mb-3 text-xs text-muted-foreground">
        {t("100% CPU 代表 1 核。仅统计工作容器，不含网络代理容器。", "100% CPU corresponds to one core. Measurements cover only the work container and exclude its network proxy.")}{!offline && !latest && measured && t(" 最新采样缺失，图中仅保留历史数据。", " The latest sample is missing. Charts show historical data only.")}
      </p>
      {measured ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <History
              data={data.map((s) => ({ at: s.at, value: s.cpu }))}
              title={t("容器 CPU", "Container CPU")}
              unit="%"
              expired={expired}
              limit={measured.cpuLimit > 0 ? measured.cpuLimit + t(" 核", " cores") : t("未知", "Unknown")}
            />
            <History
              data={data.map((s) => ({ at: s.at, value: s.memory == null ? null : s.memory / MiB }))}
              title={t("容器工作集", "Container working set")}
              unit="MiB"
              expired={expired}
              limit={measured.memoryLimit > 0 ? bytes(measured.memoryLimit) : t("未知", "Unknown")}
            />
          </div>
          <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs tabular-nums [&_dt]:text-muted-foreground">
            <div className="flex gap-2">
              <dt>PIDs</dt>
              <dd>{current?.pids ?? "—"}</dd>
            </div>
            <div className="flex gap-2">
              <dt>{t("块设备累计读取", "Block device reads")}</dt>
              <dd>{current ? bytes(current.readBytes) : "—"}</dd>
            </div>
            <div className="flex gap-2">
              <dt>{t("块设备累计写入", "Block device writes")}</dt>
              <dd>{current ? bytes(current.writeBytes) : "—"}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          {offline ? t("没有可用的历史容器指标。", "No historical container metrics available.") : t("等待 Atoll 返回容器指标。如果持续无数据，请检查采集接口和租约状态。", "Waiting for Atoll metrics. If this continues, check the metrics endpoint and lease status.")}
        </p>
      )}
    </section>
  );
}

export function Resources({ agent, offline }: { agent: Agent; offline: boolean }) {
  const t = useText();
  const samples = agent.samples ?? [];
  const latest = samples.at(-1);
  const expired = !offline && !!latest && stale(latest.at, 12000);
  return (
    <>
      <section aria-label={t("Agent 进程树", "Agent process tree")} className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{t("Agent 进程树", "Agent process tree")}</h3>
          <span className="text-xs text-muted-foreground">
            {offline ? t("历史采样", "Historical samples") : expired ? t("采样已过期", "Stale sample") : t("执行节点", "Worker")}
            {latest && " · " + latest.processes + t(" 个进程 · ", " processes · ") + samples.length + t(" 次采样", " samples")}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <History data={samples.map((s) => ({ at: s.at, value: s.cpu }))} title={t("进程树 CPU", "Process tree CPU")} unit="%" expired={expired} />
          <History data={samples.map((s) => ({ at: s.at, value: s.rss / MiB }))} title={t("常驻内存（RSS）", "Resident memory (RSS)")} unit="MiB" expired={expired} />
        </div>
      </section>
      {agent.template && <Container samples={samples} offline={offline} />}
    </>
  );
}
