import { Ban, CirclePause, CirclePlay } from "lucide-react";
import { Checkbox } from "@luminyra/console/ui/checkbox";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@luminyra/console/ui/dialog";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { localTime, submitted, type State, type Kind, type Status } from "./api";
import { Choice, Field, MomentField, useLabels, useText, useWorkspace } from "./shared";

import { ResourceChoice } from "./resources";

type Edit = { [K in Kind]: { kind: K; item?: State[K][number] } }[Kind];

export function Editor({ edit, close }: { edit: Edit; close: () => void }) {
  const { api, scope, destinations } = useWorkspace();
  const t = useText(),
    labels = useLabels();
  const current = edit.item;
  const [status, setStatus] = useState<Status>(current && "status" in current ? current.status : "active");
  // The same for every try, so that one after a lost reply creates nothing twice.
  const [key] = useState(() => crypto.randomUUID());
  const save = useMutation(
    {
      mutationFn: async (data: FormData) => {
        const read = (name: string) => String(data.get(name) ?? "").trim();
        const base = { id: current?.id, revision: current?.revision, name: read("name") };
        if (!base.name) throw new Error(t("请输入名称", "Enter a name"));
        const send = (value: object) => api.save(scope, edit.kind, value, current ? undefined : key);
        switch (edit.kind) {
          case "channels":
            return send(base);
          case "placements":
            return send({ ...base, channel: edit.item?.channel ?? read("channel") });
          case "campaigns": {
            const starts_at = submitted(read("starts_at"), edit.item?.starts_at),
              ends_at = submitted(read("ends_at"), edit.item?.ends_at);
            if (starts_at && ends_at && Date.parse(starts_at) >= Date.parse(ends_at)) throw new Error(t("结束时间应晚于开始时间", "End must be later than start"));
            return send({ ...base, status, goal: read("goal"), destination: read("destination"), starts_at, ends_at });
          }
          case "links":
            return send({
              ...base,
              status,
              campaign: edit.item?.campaign ?? read("campaign"),
              placement: edit.item?.placement ?? read("placement"),
              expires_at: submitted(read("expires_at"), edit.item?.expires_at),
              shareable: data.has("shareable"),
            });
        }
      },
      onSuccess: () => {
        toast.success(t("已保存", "Saved"));
        close();
      },
      retry: false,
    },
    api.client,
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) close();
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <div className="grid gap-1">
          <DialogTitle>
            {current ? t("编辑", "Edit") : t("新建", "New")} · {labels[edit.kind]}
          </DialogTitle>
          <DialogDescription className="break-all">
            {scope.app_id} · {scope.env}
          </DialogDescription>
        </div>
        <form
          className="grid min-w-0 gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!save.isPending) save.mutate(new FormData(e.currentTarget));
          }}
        >
          <Field label={t("名称", "Name")}>
            <Input required name="name" defaultValue={current?.name} />
          </Field>
          {edit.kind === "campaigns" && (
            <>
              <Field label={t("推广目标", "Goal")}>
                <Input name="goal" defaultValue={edit.item?.goal} />
              </Field>
              <Choice
                label={t("落地页", "Destination")}
                items={destinations.map((id) => ({ id, name: id }))}
                required
                name="destination"
                value={edit.item?.destination}
              />
              {edit.item?.destination && !destinations.includes(edit.item.destination) && (
                <p role="alert" className="text-destructive">
                  {t("当前落地页已不在允许列表中，请重新选择。", "The current destination is no longer allowed. Choose another one.")}
                </p>
              )}
              {current && (
                <p className="text-muted-foreground">
                  {t("更换落地页会影响此活动的全部短链接和二维码。", "A new destination applies to all links and QR codes for this campaign.")}
                </p>
              )}
              <MomentField label={t("开始时间（本地时间）", "Starts (local time)")} name="starts_at" initial={localTime(edit.item?.starts_at ?? "")} />
              <MomentField label={t("结束时间（本地时间）", "Ends (local time)")} name="ends_at" initial={localTime(edit.item?.ends_at ?? "")} />
            </>
          )}
          {edit.kind === "placements" && (
            <ResourceChoice kind="channels" label={t("所属渠道", "Channel")} required name="channel" value={edit.item?.channel} disabled={!!current} />
          )}
          {edit.kind === "links" && (
            <>
              <ResourceChoice
                kind="campaigns"
                label={t("所属活动", "Campaign")}
                name="campaign"
                required
                criteria={{ eligible: true }}
                value={edit.item?.campaign}
                disabled={!!current}
              />
              <ResourceChoice
                kind="placements"
                label={t("投放点位", "Placement")}
                name="placement"
                required
                value={edit.item?.placement}
                disabled={!!current}
              />
              <MomentField label={t("到期时间（本地时间）", "Expires (local time)")} name="expires_at" initial={localTime(edit.item?.expires_at ?? "")} />
              <label className="flex items-start gap-2">
                <Checkbox name="shareable" className="mt-1" defaultChecked={edit.item?.shareable} />
                {t("允许用户生成个人分享链接", "Allow personal referral links")}
              </label>
            </>
          )}
          {(edit.kind === "campaigns" || edit.kind === "links") && (
            <>
              <Field label={t("状态", "Status")}>
                <SelectDropdown
                  aria-label={t("状态", "Status")}
                  value={status}
                  onChange={(next) => setStatus(next as Status)}
                  items={[
                    { value: "active", icon: <CirclePlay />, label: labels.active },
                    { value: "paused", icon: <CirclePause />, label: labels.paused },
                    ...(current ? [{ value: "revoked", icon: <Ban />, label: labels.revoked }] : []),
                  ]}
                />
              </Field>
              {status === "revoked" && (
                <label className="flex items-start gap-2 text-destructive">
                  <Checkbox required className="mt-1" />
                  {t("确认永久撤销。关联的二维码将失效，此操作无法恢复。", "Permanently revoke and disable related QR codes. This cannot be undone.")}
                </label>
              )}
            </>
          )}
          <ErrorAlert
            error={
              (save.error as { status?: number } | null)?.status !== 409
                ? save.error
                : current
                  ? t("未保存：打开后已有其他人修改。请关闭后重新编辑。", "Not saved: someone else changed this after you opened it. Close and edit it again.")
                  : t("上一次请求已创建此项，内容与当前填写的不同。请关闭后在列表中编辑。", "The last request already created this with other content. Close and edit it in the list.")
            }
          />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={close}>
              {t("取消", "Cancel")}
            </Button>
            <Button type="submit" disabled={save.isPending} variant={status === "revoked" ? "danger" : "default"}>
              {status === "revoked" ? t("永久撤销", "Revoke") : t("保存", "Save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export type { Edit };
