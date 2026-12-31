import { ErrorAlert } from "@luminyra/console/error-alert";
import { Input } from "@luminyra/console/ui/input";
import { Section, List, ListItem } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@luminyra/console/ui/dialog";
import { Copy, Download, Plus, QrCode } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { type Kind, type Link, sourceName, canExport } from "./api";
import { type Edit, Editor } from "./editor";
import { archive, download, png, svg } from "./qr";
import { StatusLabel, useLabels, useText, useWorkspace } from "./shared";

import { Pager, ResourceChoice, useCatalog, useSearchTerm } from "./resources";

function QR({ link, close }: { link: Link; close: () => void }) {
  const t = useText();
  const href = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg(link.url));
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent>
        <DialogTitle className="break-all pr-5">{link.name}</DialogTitle>
        <DialogDescription className="break-all">{link.url}</DialogDescription>
        <img alt={t("推广二维码", "Campaign QR code")} width={256} height={256} className="mx-auto aspect-square max-w-full" src={href} />
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="outline" onClick={() => download(href, link.code + ".svg")}>
            <Download />
            SVG
          </Button>
          <Button onClick={() => download(png(link.url), link.code + ".png")}>
            <Download />
            PNG
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export type Filters = { campaign: string; channel: string; placement: string; link: string };
export const emptyFilters: Filters = { campaign: "", channel: "", placement: "", link: "" };
export function FiltersPanel({ value, setValue, withLink }: { value: Filters; setValue: (value: Filters) => void; withLink?: boolean }) {
  const t = useText();
  return (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <ResourceChoice
        kind="campaigns"
        label={t("活动", "Campaign")}
        value={value.campaign}
        onChange={(campaign) => setValue({ ...value, campaign, link: "" })}
      />
      <ResourceChoice
        kind="channels"
        label={t("渠道", "Channel")}
        value={value.channel}
        onChange={(channel) => setValue({ ...value, channel, placement: "", link: "" })}
      />
      <ResourceChoice
        kind="placements"
        label={t("点位", "Placement")}
        value={value.placement}
        criteria={{ channel: value.channel }}
        onChange={(placement) => setValue({ ...value, placement, link: "" })}
      />
      {withLink && (
        <ResourceChoice
          kind="links"
          label={t("短链接", "Short link")}
          value={value.link}
          criteria={{ campaign: value.campaign, placement: value.placement, channel: value.channel }}
          onChange={(link) => setValue({ ...value, link })}
        />
      )}
    </div>
  );
}

function exportBatch(links: Link[]) {
  const href = URL.createObjectURL(new Blob([new Uint8Array(archive(links))], { type: "application/zip" }));
  download(href, "beacon-qr.zip");
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}
export function Catalog({ kind }: { kind: Kind }) {
  const { api, scope, summary, destinations } = useWorkspace();
  const labels = useLabels(),
    t = useText();
  const [edit, setEdit] = useState<Edit>();
  const [qr, setQR] = useState<Link>();
  const [filters, setFilters] = useState(emptyFilters);
  const [search, setSearch] = useState("");
  const q = useSearchTerm(search);
  const { campaign, channel, placement } = filters;
  const criteria = kind === "links" ? { q, campaign, channel, placement } : { q };
  const page = useCatalog(kind, criteria);
  const data = page.query.data,
    entries = data?.items ?? [],
    related = data?.related;
  const [exporting, setExporting] = useState(false);
  const exportingRequest = useRef<AbortController | null>(null);
  useEffect(() => () => exportingRequest.current?.abort(), []);
  async function exportAll() {
    if (exportingRequest.current) return;
    const controller = new AbortController();
    exportingRequest.current = controller;
    setExporting(true);
    try {
      const links = await api.exportLinks(scope, criteria, controller.signal);
      if (!controller.signal.aborted && links.length) exportBatch(links);
      else if (!controller.signal.aborted) toast.info(t("没有可导出的二维码", "No eligible QR codes"));
    } catch (error) {
      if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : t("下载失败", "Download failed"));
    } finally {
      exportingRequest.current = null;
      if (!controller.signal.aborted) setExporting(false);
    }
  }
  const searchLabel = t("搜索" + labels[kind], "Search " + labels[kind].toLowerCase());
  const help = {
    campaigns: destinations.length
      ? t("落地页由服务端授权。更换落地页时，已印刷的二维码仍可使用。", "Change an approved destination without reprinting QR codes.")
      : t("请先在推广服务配置落地页。", "Configure destinations in Beacon first."),
    channels: t("按触达方式区分流量来源。", "Group traffic by acquisition channel."),
    placements: t("为每个投放位置设置独立点位。", "Create a placement for each location or surface."),
    links: t(
      "每个点位使用独立短链接。批量下载包含筛选范围内已启用、未过期且活动正在进行的二维码。",
      "Use one link per placement. ZIP includes enabled, unexpired codes of running campaigns matching the filters.",
    ),
  }[kind];
  const canCreate = {
    campaigns: destinations.length > 0,
    channels: true,
    placements: summary.channels > 0,
    links: summary.placements > 0 && summary.eligible_campaigns > 0,
  }[kind];
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t("已复制链接", "Link copied"));
    } catch {
      toast.error(t("无法访问剪贴板，请手动复制。", "Clipboard unavailable. Copy the URL manually."));
    }
  }
  return (
    <>
      <Section
        flush
        title={labels[kind]}
        description={help}
        action={
          <>
            {kind === "links" && (
              <Button size="sm" variant="outline" disabled={exporting || !data?.active_count || search.trim() !== q} onClick={() => void exportAll()}>
                <Download />
                {exporting ? t("正在打包…", "Preparing ZIP…") : "ZIP (" + (data?.active_count ?? "…") + ")"}
              </Button>
            )}
            <Button disabled={!canCreate} size="sm" onClick={() => setEdit({ kind })}>
              <Plus />
              {t("新建", "New")}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 px-4 pt-4 sm:px-5">
          <Input
            type="search"
            value={search}
            aria-label={searchLabel}
            placeholder={searchLabel}
            className="sm:max-w-sm"
            onChange={(event) => setSearch(event.target.value)}
          />
          {kind === "links" && <FiltersPanel value={filters} setValue={setFilters} />}
          <ErrorAlert error={page.error} />
        </div>
        <List
          loading={page.query.isLoading}
          empty={
            !page.error &&
            !entries.length &&
            (q || campaign || channel || placement
              ? t("无匹配结果", "No matches")
              : canCreate
                ? t("暂无记录", "No records")
                : kind === "links"
                  ? t("请先创建活动、渠道和点位。", "Create a campaign, channel and placement first.")
                  : kind === "placements"
                    ? t("请先创建渠道。", "Create a channel first.")
                    : help)
          }
        >
          {entries.map((item: NonNullable<Edit["item"]>) => {
            const placement = "placement" in item ? related?.placements.find((p) => p.id === item.placement) : null;
            return (
              <ListItem key={item.id} className="flex-wrap py-3">
                <div className="grid min-w-0 flex-1 basis-48 gap-1 break-all">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{item.name}</strong>
                    {"status" in item && (
                      <StatusLabel
                        status={item.status}
                        start={"starts_at" in item ? item.starts_at : ""}
                        end={"ends_at" in item ? item.ends_at : item.expires_at}
                        campaign={"campaign" in item ? related?.campaigns.find((c) => c.id === item.campaign) : undefined}
                      />
                    )}
                  </div>
                  {"destination" in item && (
                    <>
                      <p>{item.goal}</p>
                      <p className="text-muted-foreground">{item.destination}</p>
                      {(item.starts_at || item.ends_at) && (
                        <p className="text-muted-foreground">
                          {item.starts_at ? new Date(item.starts_at).toLocaleString() : "…"} – {item.ends_at ? new Date(item.ends_at).toLocaleString() : "…"}
                        </p>
                      )}
                    </>
                  )}
                  {"channel" in item && <p className="text-muted-foreground">{sourceName(related?.channels ?? [], item.channel)}</p>}
                  {"url" in item && (
                    <>
                      <p>
                        {[
                          sourceName(related?.campaigns ?? [], item.campaign),
                          placement && sourceName(related?.channels ?? [], placement.channel),
                          placement?.name,
                          item.shareable && t("可生成个人分享链接", "Referrals enabled"),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <p className="select-all text-muted-foreground">{item.url}</p>
                      {item.expires_at && (
                        <p className="text-muted-foreground">
                          {t("到期", "Expires")} {new Date(item.expires_at).toLocaleString()}
                        </p>
                      )}
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {"url" in item && canExport(item, related?.campaigns ?? []) && (
                    <>
                      <Button variant="quiet" size="sm" onClick={() => void copy(item.url)}>
                        <Copy />
                        {t("复制", "Copy")}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setQR(item)}>
                        <QrCode />
                        {t("二维码", "QR code")}
                      </Button>
                    </>
                  )}
                  {!("status" in item && item.status === "revoked") && (
                    <Button variant="quiet" size="sm" onClick={() => setEdit({ kind, item } as Edit)}>
                      {t("编辑", "Edit")}
                    </Button>
                  )}
                </div>
              </ListItem>
            );
          })}
        </List>
        <Pager page={page} />
      </Section>
      {edit && <Editor edit={edit} close={() => setEdit(undefined)} />}
      {qr && <QR link={qr} close={() => setQR(undefined)} />}
    </>
  );
}
