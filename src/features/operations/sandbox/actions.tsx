import { ConfirmDialog } from "@luminyra/console/confirm-dialog";
import { FormDialog } from "@luminyra/console/form-dialog";
import { FormField } from "@luminyra/console/form-field";
import { time } from "@luminyra/console/lib/format";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { Plus } from "lucide-react";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";

import type { AtollClient } from "@luminyra/atoll";
import { extended, extension, type Lease, type Template } from "./model";

interface Props {
  client: AtollClient;
  zh: boolean;
  refresh: () => Promise<void>;
  // A list that could not be read again opens nothing new. What is open stays.
  disabled?: boolean;
}

export function Lifetime({ client, zh, refresh, disabled, source }: Props & { source: Lease | Template }) {
  const [open, setOpen] = useState(false);
  const form = useForm({ defaultValues: { ttl: "" } });
  const key = useRef("");
  const lease = "id" in source;
  const limits = () => lease ? extension(source, Date.now()) : { min: 1, max: source.max_ttl_seconds };
  const { min, max } = limits();
  const title = lease ? (zh ? "延长租约" : "Extend lease") : (zh ? "创建沙箱" : "Create sandbox");
  const action = lease ? (zh ? "延长" : "Extend") : (zh ? "创建" : "Create");
  if (lease && max < min) return null;
  return (
    <FormDialog
      form={form}
      invalidates={false}
      open={open}
      trigger={<Button size="sm" variant={lease ? "quiet" : "outline"} disabled={disabled}>{!lease && <Plus />}{action}</Button>}
      title={title}
      description={lease ? `${source.template} · ${source.id}` : `${source.name} · v${source.version} · ${source.cpu} CPU · ${source.memory_mib} MiB`}
      submitLabel={action}
      done={lease ? (zh ? "租约已延长" : "Lease extended") : (zh ? "已提交沙箱申请" : "Sandbox requested")}
      onOpenChange={(next) => {
        if (next) {
          // Keep one key across retries if a creation response was lost.
          if (!lease) key.current = crypto.randomUUID();
          const { min, max } = limits();
          form.reset({ ttl: String(lease ? Math.min(min + 1799, Math.max(min, max - 30)) : source.default_ttl_seconds) });
        }
        setOpen(next);
      }}
      onSubmit={async ({ ttl }) => {
        const ttl_seconds = Number(ttl);
        const { min, max } = limits();
        if (!Number.isInteger(ttl_seconds) || ttl_seconds < min || ttl_seconds > max) {
          throw new Error(zh ? `请填写 ${min} 到 ${max} 之间的整数。` : `Enter a whole number from ${min} to ${max}.`);
        }
        if (lease) {
          const result = await client.extend(source.id, ttl_seconds);
          await refresh();
          if (!extended(source, result)) throw new Error(zh
            ? "未确认租约到期时间延后，请核对最新时间后再试。"
            : "Could not confirm a later expiry. Check the current expiry before retrying.");
        } else {
          await client.createLease({ template: source.name, ttl_seconds }, key.current);
          await refresh();
        }
      }}
    >
      <FormField
        control={form.control}
        name="ttl"
        label={zh ? "从现在起的有效时长（秒）" : "Lifetime from now (seconds)"}
        description={lease
          ? (zh ? `当前到期时间 ${time(source.expires_at)}，最晚可延长至 ${time(source.max_expires_at)}。` : `Expires ${time(source.expires_at)}. Latest expiry ${time(source.max_expires_at)}.`)
          : (zh ? `最多 ${max} 秒。需要 sandbox_builder 角色。` : `Up to ${max} seconds. Requires sandbox_builder.`)}
      >
        {(field) => <Input {...field} type="number" min={min} max={max} step={1} required />}
      </FormField>
    </FormDialog>
  );
}

export function Stop({ client, zh, refresh, disabled, lease }: Props & { lease: Lease }) {
  const label = zh ? "结束" : "End";
  return (
    <ConfirmDialog
      trigger={<Button size="sm" variant="quietDanger" disabled={disabled}>{label}</Button>}
      title={zh ? "结束沙箱？" : "End sandbox?"}
      description={zh ? `将停止 ${lease.template}（${lease.id}）中的进程并删除沙箱内的文件。此操作无法撤销。` : `This stops all processes in ${lease.template} (${lease.id}) and deletes its files. This cannot be undone.`}
      confirmLabel={label}
      invalidates={false}
      done={zh ? "已请求结束沙箱" : "Sandbox termination requested"}
      onConfirm={async () => {
        await client.stop(lease.id);
        await refresh();
      }}
    />
  );
}
