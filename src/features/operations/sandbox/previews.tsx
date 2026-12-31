import { ConfirmDialog } from "@luminyra/console/confirm-dialog";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { FormDialog } from "@luminyra/console/form-dialog";
import { FormField } from "@luminyra/console/form-field";
import { time } from "@luminyra/console/lib/format";
import { List, ListItem, Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { useQuery } from "@tanstack/react-query";
import { Link, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { type AtollClient, HttpError } from "@luminyra/atoll";
import { type Lease, createdPreview, previews } from "./model";

type Props = { client: AtollClient; zh: boolean; refresh: () => Promise<void>; lease: Lease };
type Form = { port: string; ttl: string };

const modeLabel = (mode: ReturnType<typeof previews.parse>["mode"], zh: boolean) => ({
  integrated: zh ? "集成预览" : "Integrated",
  standalone: zh ? "独立边缘预览" : "Standalone edge",
  disabled: zh ? "未启用" : "Disabled",
  unknown: zh ? "旧服务" : "Legacy service",
}[mode]);

async function refreshOnConflict(error: unknown, refresh: Props["refresh"]) {
  if (error instanceof HttpError && [401, 403, 409].includes(error.status)) {
    try {
      await refresh();
    } catch {
      // Keep the original service error visible if refreshing also fails.
    }
  }
  throw error;
}

export function Previews({ client, zh, refresh, lease }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  // The service names a link only once, when it is made.
  const [links, setLinks] = useState<{ id: string; port: number; url: string }[]>([]);
  const drop = (id: string) => setLinks((all) => all.filter((link) => link.id !== id));
  const form = useForm<Form>({ defaultValues: { port: "", ttl: "3600" } });
  useEffect(() => {
    setExpanded(false);
    setDialogOpen(false);
    setLinks([]);
  }, [lease.id]);
  const key = ["operations", "atoll", "previews", lease.id];
  const query = useQuery({
    queryKey: key,
    enabled: expanded,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      try {
        return previews.parse(await client.previews(lease.id, AbortSignal.timeout(20_000)));
      } catch (error) {
        return refreshOnConflict(error, refresh);
      }
    },
  });
  const create = async ({ port, ttl }: Form) => {
    const portNumber = Number(port);
    const ttlNumber = Number(ttl);
    if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
      throw new Error(zh ? "端口必须是 1 到 65535 的整数。" : "Port must be a whole number from 1 to 65535.");
    }
    if (!Number.isInteger(ttlNumber) || ttlNumber < 1 || ttlNumber > 86400) {
      throw new Error(zh ? "有效期必须是 1 到 86400 秒。" : "Lifetime must be 1 to 86400 seconds.");
    }
    try {
      const result = createdPreview.parse(await client.openPreview(lease.id, portNumber, ttlNumber));
      setLinks((all) => [...all, { id: result.id, port: portNumber, url: result.url }]);
      await query.refetch();
    } catch (error) {
      await refreshOnConflict(error, refresh);
    }
  };
  const close = async (id: string) => {
    try {
      await client.closePreview(lease.id, id);
      drop(id);
      await query.refetch();
    } catch (error) {
      await refreshOnConflict(error, refresh);
    }
  };
  const mode = query.data?.mode ?? "unknown";
  const linkCount = query.data?.previews.length ?? 0;
  return (
    <Section
      title={zh ? "端口预览" : "Port previews"}
      ariaLabel={`${zh ? "端口预览" : "Port previews"} · ${lease.id}`}
      description={zh ? "按需读取预览链接。链接只在当前页面保留，不写入共享缓存。" : "Preview links load on demand and stay only in this page, outside the shared cache."}
      action={<Button size="sm" variant="outline" onClick={() => setExpanded((value) => !value)}>{expanded ? (zh ? "收起" : "Hide") : (zh ? "查看" : "View")}</Button>}
    >
      {expanded && <>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{zh ? "模式" : "Mode"} · {modeLabel(mode, zh)}</span>
          {query.data !== undefined && <span>{zh ? "预览数" : "Links"} · {linkCount}</span>}
          <FormDialog
            form={form}
            invalidates={false}
            open={dialogOpen}
            onOpenChange={(next) => {
              if (next) form.reset({ port: "", ttl: "3600" });
              setDialogOpen(next);
            }}
            onSubmit={create}
            title={zh ? "创建端口预览" : "Create port preview"}
            description={zh ? "预览只适用于模板允许的端口。" : "The template must allow previews for the selected port."}
            submitLabel={zh ? "创建" : "Create"}
            done={zh ? "预览已创建" : "Preview created"}
            trigger={<Button size="sm"><Plus />{zh ? "创建" : "Create"}</Button>}
          >
            <FormField control={form.control} name="port" label={zh ? "端口" : "Port"}>
              {(field) => <Input {...field} type="number" min={1} max={65535} step={1} required />}
            </FormField>
            <FormField control={form.control} name="ttl" label={zh ? "有效期（秒）" : "Lifetime (seconds)"}>
              {(field) => <Input {...field} type="number" min={1} max={86400} step={1} required />}
            </FormField>
          </FormDialog>
        </div>
        {links.map(({ id, port, url }) => <div key={id} className="flex min-w-0 items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm">
          <Link className="size-4 shrink-0" aria-hidden />
          <span className="shrink-0 text-muted-foreground">{port}</span>
          <a className="min-w-0 truncate text-brand-ink hover:underline" href={url} target="_blank" rel="noreferrer">{url}</a>
          <Button size="icon" variant="ghost" aria-label={zh ? "清除链接" : "Clear link"} onClick={() => drop(id)}><X /></Button>
        </div>)}
        {query.error ? <ErrorAlert error={query.error} /> : <List loading={query.isPending} empty={!linkCount && (zh ? "还没有预览链接。" : "No preview links yet.")}>
          {query.data?.previews.map((preview) => <ListItem key={preview.id}>
            <div className="grid min-w-0 gap-1">
              <span className="font-medium">{zh ? "端口" : "Port"} {preview.port}</span>
              <span className="text-xs text-muted-foreground">{preview.id} · {zh ? "到期" : "Expires"} {time(preview.expires_at)}</span>
            </div>
            <ConfirmDialog
              trigger={<Button size="sm" variant="quietDanger">{zh ? "撤销" : "Revoke"}</Button>}
              title={zh ? "撤销预览？" : "Revoke preview?"}
              description={zh ? `端口 ${preview.port} 的预览链接将立即失效。` : `The preview link for port ${preview.port} will stop working immediately.`}
              confirmLabel={zh ? "撤销" : "Revoke"}
              invalidates={false}
              done={zh ? "预览已撤销" : "Preview revoked"}
              onConfirm={() => close(preview.id)}
            />
          </ListItem>)}
        </List>}
      </>}
    </Section>
  );
}
