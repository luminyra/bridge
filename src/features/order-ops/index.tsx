import { Crumbs } from "@luminyra/console/crumbs";
import { PageHeader } from "@luminyra/console/page-header";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { Badge } from "@luminyra/console/ui/badge";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { ExternalLink, Filter, PackageCheck, Search, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { useApps } from "@/context/apps";
import { appendServiceContext, createServiceContext, encodeServiceContext } from "@/lib/service-manifest";

type OrderState = "待支付" | "处理中" | "已完成" | "售后中";

type Order = {
  id: string;
  customer: string;
  amount: string;
  state: OrderState;
  createdAt: string;
};

const orders: Order[] = [
  { id: "ORD-20261230-1042", customer: "林晓雨", amount: "¥ 1,280.00", state: "处理中", createdAt: "今天 10:42" },
  { id: "ORD-20261230-1038", customer: "周明远", amount: "¥ 399.00", state: "待支付", createdAt: "今天 10:38" },
  { id: "ORD-20261230-1017", customer: "陈思远", amount: "¥ 2,680.00", state: "已完成", createdAt: "今天 10:17" },
  { id: "ORD-20261229-2211", customer: "赵安然", amount: "¥ 688.00", state: "售后中", createdAt: "昨天 22:11" },
];

const stateTone: Record<OrderState, "default" | "secondary" | "destructive" | "outline"> = {
  待支付: "outline",
  处理中: "secondary",
  已完成: "default",
  售后中: "destructive",
};

export function OrderOpsPage() {
  const { t, i18n } = useTranslation();
  const { app, current } = useApps();
  const [query, setQuery] = useState("");
  const [state, setState] = useState<OrderState | "全部状态">("全部状态");
  const appId = current?.appId || app || "app_demo";
  const appName = current?.name || appId;
  const context = useMemo(() => createServiceContext({
    appId,
    userId: "user_demo",
    locale: i18n.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    permissions: ["orders.read", "orders.manage"],
  }), [appId, i18n.language]);
  const embeddedURL = appendServiceContext("/order-ops-embedded.html", context);
  const externalURL = appendServiceContext("/order-ops-external.html", context);
  const filtered = orders.filter((order) => {
    const matchesQuery = !query || `${order.id} ${order.customer}`.toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (state === "全部状态" || order.state === state);
  });

  return (
    <div className="deck-workspace space-y-5">
      <Crumbs items={[{ label: t("nav.home"), to: "/" }, { label: t("orderOps.title") }]} />
      <PageHeader
        title={t("orderOps.title")}
        description={t("orderOps.description", { app: appName })}
        badges={<Badge variant="outline">{t("orderOps.demoBadge")}</Badge>}
      />
      <section className="deck-surface border-brand-ink/20 bg-brand-wash/20 p-4 sm:p-5" aria-labelledby="order-ops-overview">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-ink text-white"><PackageCheck className="size-5" aria-hidden /></div>
            <div className="min-w-0">
              <h2 id="order-ops-overview" className="text-base font-semibold">{t("orderOps.overviewTitle")}</h2>
              <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("orderOps.overviewDescription")}</p>
            </div>
          </div>
          <div className="rounded-lg border bg-card px-3 py-2 text-sm">
            <span className="text-muted-foreground">{t("orderOps.currentApp")}</span>
            <strong className="ms-2">{appName}</strong>
            <code className="ms-2 text-xs text-muted-foreground">{appId}</code>
          </div>
        </div>
      </section>

      <section aria-labelledby="order-ops-modes">
        <div className="mb-3 flex items-center gap-2"><ShieldCheck className="size-4 text-brand-ink" aria-hidden /><h2 id="order-ops-modes" className="text-section">{t("orderOps.modesTitle")}</h2></div>
        <p className="mb-4 text-sm text-muted-foreground">{t("orderOps.modesDescription")}</p>
        <div className="grid gap-4 xl:grid-cols-3">
          <article className="deck-surface flex flex-col p-4 sm:p-5" aria-labelledby="order-ops-native-title">
            <ModeHeading id="order-ops-native-title" label={t("orderOps.nativeLabel")} title={t("orderOps.nativeTitle")} description={t("orderOps.nativeDescription")} tone="bg-brand-ink" />
            <NativeOrderConsole filtered={filtered} query={query} state={state} setQuery={setQuery} setState={setState} />
          </article>
          <article className="deck-surface flex flex-col p-4 sm:p-5" aria-labelledby="order-ops-embedded-title">
            <ModeHeading id="order-ops-embedded-title" label={t("orderOps.embeddedLabel")} title={t("orderOps.embeddedTitle")} description={t("orderOps.embeddedDescription")} tone="bg-sky-600" />
            <div className="mt-4 overflow-hidden rounded-lg border bg-muted/20">
              <iframe className="block h-[28rem] w-full border-0" title={t("orderOps.embeddedFrameTitle")} src={embeddedURL} />
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{t("orderOps.embeddedHint")}</p>
          </article>
          <article className="deck-surface flex flex-col p-4 sm:p-5" aria-labelledby="order-ops-external-title">
            <ModeHeading id="order-ops-external-title" label={t("orderOps.externalLabel")} title={t("orderOps.externalTitle")} description={t("orderOps.externalDescription")} tone="bg-violet-600" />
            <div className="mt-4 flex flex-1 flex-col justify-between rounded-lg border bg-muted/20 p-4">
              <div>
                <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-violet-600 text-white"><ExternalLink className="size-6" aria-hidden /></div>
                <h3 className="font-semibold">{t("orderOps.externalPanelTitle")}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{t("orderOps.externalPanelDescription")}</p>
                <dl className="mt-5 grid gap-2 text-xs">
                  <ContextRow label={t("orderOps.contextApp")} value={context.appId} />
                  <ContextRow label={t("orderOps.contextLocale")} value={context.locale} />
                  <ContextRow label={t("orderOps.contextVersion")} value={context.contextVersion} />
                </dl>
              </div>
              <Button className="mt-6 w-full" render={<a href={externalURL} target="_blank" rel="noreferrer" />}>
                {t("orderOps.openExternal")}<ExternalLink className="ms-2 size-4" aria-hidden />
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{t("orderOps.externalHint")}</p>
          </article>
        </div>
      </section>
      <p className="text-xs text-muted-foreground">{t("orderOps.protocolNote", { token: encodeServiceContext(context).slice(0, 12) + "…" })}</p>
    </div>
  );
}

function ModeHeading({ id, label, title, description, tone }: { id: string; label: string; title: string; description: string; tone: string }) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-2"><span className={`size-2.5 rounded-full ${tone}`} aria-hidden /><span className="text-xs font-medium text-muted-foreground">{label}</span></div>
      <h3 id={id} className="text-base font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

function NativeOrderConsole({ filtered, query, state, setQuery, setState }: { filtered: Order[]; query: string; state: OrderState | "全部状态"; setQuery: (value: string) => void; setState: (value: OrderState | "全部状态") => void }) {
  const { t } = useTranslation();
  return (
    <div className="mt-4 flex flex-1 flex-col">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="relative"><Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("orderOps.searchPlaceholder")} aria-label={t("orderOps.searchPlaceholder")} className="ps-9" /></div>
        <div className="flex items-center gap-2 text-sm"><Filter className="size-4 text-muted-foreground" aria-hidden /><SelectDropdown aria-label={t("orderOps.stateFilter")} className="w-auto min-w-28" value={state} onChange={(value) => setState(value as OrderState | "全部状态")} items={[{ value: "全部状态", label: "全部状态" }, ...(["待支付", "处理中", "已完成", "售后中"] as const).map((value) => ({ value, label: value }))]} /></div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-4">
        {(["全部", "待支付", "处理中", "已完成"] as const).map((label, index) => <div key={label} className="rounded-md bg-muted/60 px-2 py-2"><strong className="block text-lg tabular-nums">{index === 0 ? orders.length : orders.filter((order) => order.state === label).length}</strong><span className="text-muted-foreground">{label}</span></div>)}
      </div>
      <div className="mt-4 overflow-hidden rounded-lg border">
        <table className="w-full text-left text-xs"><caption className="sr-only">{t("orderOps.orderList")}</caption><thead className="bg-muted/50 text-muted-foreground"><tr><th className="px-3 py-2 font-medium">{t("orderOps.orderId")}</th><th className="px-3 py-2 font-medium">{t("orderOps.amount")}</th><th className="px-3 py-2 font-medium">{t("orderOps.orderState")}</th></tr></thead><tbody>{filtered.map((order) => <tr key={order.id} className="border-t"><td className="px-3 py-2"><span className="block font-medium">{order.id}</span><span className="text-muted-foreground">{order.customer}</span></td><td className="px-3 py-2 whitespace-nowrap">{order.amount}</td><td className="px-3 py-2"><Badge variant={stateTone[order.state]}>{order.state}</Badge></td></tr>)}{filtered.length === 0 && <tr><td colSpan={3} className="px-3 py-8 text-center text-muted-foreground">{t("orderOps.noMatches")}</td></tr>}</tbody></table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{t("orderOps.nativeDataHint")}</p>
    </div>
  );
}

function ContextRow({ label, value }: { label: string; value: string }) {
  return <div className="flex items-center justify-between gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="truncate font-mono">{value}</dd></div>;
}
