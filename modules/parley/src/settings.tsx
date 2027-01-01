import { zodResolver } from "@hookform/resolvers/zod";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { FormField } from "@luminyra/console/form-field";
import { FormSection } from "@luminyra/console/form-section";
import { Row, Settings } from "@luminyra/console/section";
import { Input } from "@luminyra/console/ui/input";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { ServiceResponseError } from "@/lib/service-client";

import type { Access } from "./people";
import { type Change, type Limits, type SettingsPage, within } from "./settings-model";
import { useText } from "./text";

const settingsPath = (app: string) => "/v1/admin/settings?" + new URLSearchParams({ app_id: app });

// RoomLimits is what operators set for the rooms of an app. A Parley that has
// no such settings answers 404, and nothing is shown.
export function RoomLimits({ app, scope, cache, api }: Access) {
  const query = useQuery(
    {
      queryKey: ["settings", scope, app],
      queryFn: async () => {
        try {
          return await api<SettingsPage>(settingsPath(app));
        } catch (error) {
          if (error instanceof ServiceResponseError && error.status === 404) return null;
          throw error;
        }
      },
    },
    cache,
  );
  if (query.error) return <ErrorAlert error={query.error} />;
  if (!query.data) return null;
  return <LimitsForm page={query.data} {...{ app, scope, cache, api }} />;
}

function LimitsForm({ page, app, scope, cache, api }: Access & { page: SettingsPage }) {
  const text = useText();
  const { settings, ranges, canChange } = page;
  const typed = (name: keyof Limits) => {
    const { min, max } = ranges[name];
    return z.string().refine((v) => within(v, ranges[name]) !== undefined, {
      error: text(`请填写 ${min} 到 ${max} 之间的整数。`, `Enter a whole number from ${min} to ${max}.`),
    });
  };
  const form = useForm({
    resolver: zodResolver(z.object({ maxParticipants: typed("maxParticipants"), maxInvitations: typed("maxInvitations") })),
    values: { maxParticipants: String(settings.maxParticipants), maxInvitations: String(settings.maxInvitations) },
    // A refetch meanwhile does not undo what the operator is typing.
    resetOptions: { keepDirtyValues: true },
  });
  const save = async (v: Record<keyof Limits, string>) => {
    try {
      const saved = await api<SettingsPage["settings"]>(settingsPath(app), {
        method: "POST",
        body: { maxParticipants: Number(v.maxParticipants), maxInvitations: Number(v.maxInvitations), revision: settings.revision },
      });
      form.reset({ maxParticipants: String(saved.maxParticipants), maxInvitations: String(saved.maxInvitations) });
    } catch (error) {
      if (error instanceof ServiceResponseError && error.status === 409)
        throw new Error(text("设置刚被其他人改过，请核对最新的记录后再保存。", "Somebody else has just changed the settings. Check the latest change, then save again."));
      if (error instanceof ServiceResponseError && error.status === 403)
        throw new Error(text("当前账号没有修改设置的权限，需要 parley_settings 角色。", "This account cannot change the settings. It needs the role parley_settings."));
      throw error;
    } finally {
      await cache.invalidateQueries({ queryKey: ["settings", scope, app] });
    }
  };
  const field = (name: keyof Limits, label: string, description: string) => (
    <FormField control={form.control} name={name} label={label} description={description}>
      {(f) => <Input {...f} inputMode="numeric" autoComplete="off" readOnly={!canChange} />}
    </FormField>
  );
  return (
    <Settings>
      <FormSection
        form={form}
        title={text("房间上限", "Room limits")}
        description={canChange
          ? text("对此应用生效，保存后立即采用。", "For this app, in force once saved.")
          : text("当前账号只能查看，修改需要 parley_settings 角色。", "This account can only look. Changing them takes the role parley_settings.")}
        ask={(v) => Number(v.maxParticipants) < settings.maxParticipants
          ? {
              description: text(
                `之后新建的房间最多 ${v.maxParticipants} 人。应用后端建房时要求的人数如果更多，会被拒绝，用户将无法开始会议。请先确认应用后端传入的人数。已有的房间不受影响。`,
                `New rooms take at most ${v.maxParticipants} people. If the app's backend asks for more, Parley refuses, and its users cannot start a meeting. Check first what it asks for. Rooms that exist are not affected.`,
              ),
              confirmLabel: text("仍要调低", "Lower it"),
            }
          : undefined}
        onSubmit={save}
      >
        {field(
          "maxParticipants",
          text("每场最多人数", "People per room"),
          text(
            `${ranges.maxParticipants.min} 到 ${ranges.maxParticipants.max}，含主持人。只影响新建的房间，进行中的房间保留原来的人数上限。`,
            `From ${ranges.maxParticipants.min} to ${ranges.maxParticipants.max}, the host included. Holds for new rooms; those that are open keep the limit they have.`,
          ),
        )}
        {field(
          "maxInvitations",
          text("每场最多邀请数", "Invitations per room"),
          text(
            `${ranges.maxInvitations.min} 到 ${ranges.maxInvitations.max}，按整场累计，只用于访客通话。进行中的房间也按新上限计算，已发出的邀请仍然有效。`,
            `From ${ranges.maxInvitations.min} to ${ranges.maxInvitations.max} over the whole call, for calls with guests. Open rooms follow a new limit too; invitations already sent stay valid.`,
          ),
        )}
      </FormSection>
      {page.changes.length > 0 && <Changes changes={page.changes} />}
    </Settings>
  );
}

function Changes({ changes }: { changes: Change[] }) {
  const text = useText();
  const { i18n } = useTranslation();
  return (
    <Row title={text("修改记录", "Changes")} description={text("最近 10 次修改。", "The latest 10.")}>
      <ul className="grid gap-3 text-sm">
        {changes.map((c) => (
          <li key={c.revision}>
            {c.oldMaxParticipants !== c.newMaxParticipants && (
              <p>{text("最多人数", "People")} {c.oldMaxParticipants} → {c.newMaxParticipants}</p>
            )}
            {c.oldMaxInvitations !== c.newMaxInvitations && (
              <p>{text("最多邀请数", "Invitations")} {c.oldMaxInvitations} → {c.newMaxInvitations}</p>
            )}
            <p className="text-xs break-all text-muted-foreground">
              <time dateTime={c.changedAt}>{new Date(c.changedAt).toLocaleString(i18n.language)}</time> · {c.actor}
            </p>
          </li>
        ))}
      </ul>
    </Row>
  );
}
