import { zodResolver } from "@hookform/resolvers/zod";
import { AccentPicker } from "@luminyra/console/accent-picker";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { FormField } from "@luminyra/console/form-field";
import { MemberAvatar } from "@luminyra/console/member-avatar";
import { Section } from "@luminyra/console/section";
import { Segmented } from "@luminyra/console/segmented";
import { useTheme } from "@luminyra/console/theme-provider";
import { Badge } from "@luminyra/console/ui/badge";
import { Button } from "@luminyra/console/ui/button";
import { FieldGroup } from "@luminyra/console/ui/field";
import { Input } from "@luminyra/console/ui/input";
import { Spinner } from "@luminyra/console/ui/spinner";
import { useMutation } from "@tanstack/react-query";
import { Camera, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { z } from "zod";

import { useSession } from "@/context/session";
import { api, type Member } from "@/lib/api";
import { AvatarError, readAvatar } from "@/lib/picture";
import { required } from "@/lib/schemas";

// Profile is the signed-in member's own card: their picture, name and
// email. A member whose sign-in ward keeps changes only their picture here.
export function Profile() {
  const { t } = useTranslation();
  const { me, update } = useSession();
  const m = me.member;
  const linked = !!m.ward_user_id;
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (body: Partial<Pick<Member, "name" | "email" | "avatar">>) => api.patch<Member>("/weir/v1/me", body),
    meta: { inline: true, invalidates: [["members"]] },
    onSuccess: (member) => {
      update({ ...me, member });
      setPreview(null);
      toast.success(t("profile.saved"));
    },
    onError: () => setPreview(null),
  });

  const form = useForm({
    resolver: zodResolver(z.object({ name: required, email: z.union([z.literal(""), z.email()]) })),
    values: { name: m.name, email: m.email ?? "" },
  });

  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      const url = await readAvatar(file);
      setPreview(url);
      save.mutate({ avatar: url });
    } catch (e) {
      toast.error(t(`profile.avatarErrors.${e instanceof AvatarError ? e.problem : "unreadable"}`));
    }
  };
  const avatar = preview ?? m.avatar;

  return (
    <Section id="profile" title={t("profile.title")} description={linked ? t("profile.linked") : t("profile.description")}>
      <div className="flex flex-col gap-8 md:flex-row md:items-start">
        <div className="flex shrink-0 flex-col items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            className="group/avatar relative rounded-full outline-ring focus-visible:outline-2 focus-visible:outline-offset-2"
            aria-label={t("profile.changeAvatar")}
            disabled={save.isPending}
            onClick={() => input.current?.click()}
          >
            <MemberAvatar name={m.name} src={avatar} size="lg" className="transition-transform duration-300 ease-out-quint group-hover/avatar:scale-105" />
            <span className="absolute inset-0 grid place-items-center rounded-full bg-black/45 text-white opacity-0 transition-opacity duration-200 group-hover/avatar:opacity-100 group-focus-visible/avatar:opacity-100">
              {save.isPending ? <Spinner /> : <Camera className="size-5" />}
            </span>
          </Button>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
          <div className="flex gap-1">
            <Button size="xs" variant="ghost" disabled={save.isPending} onClick={() => input.current?.click()}>
              {t("profile.upload")}
            </Button>
            {m.avatar && (
              <Button size="xs" variant="quietDanger" disabled={save.isPending} aria-label={t("profile.removeAvatar")} onClick={() => save.mutate({ avatar: "" })}>
                <Trash2 />
              </Button>
            )}
          </div>
        </div>

        <form noValidate className="flex min-w-0 flex-1 flex-col gap-5" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
          <FieldGroup className="grid gap-5 sm:grid-cols-2">
            <FormField control={form.control} name="name" label={t("common.name")}>
              {(field) => <Input {...field} disabled={linked} autoComplete="username" />}
            </FormField>
            <FormField control={form.control} name="email" label={t("members.email")}>
              {(field) => <Input {...field} type="email" disabled={linked} autoComplete="email" placeholder="you@example.com" />}
            </FormField>
          </FieldGroup>
          <ErrorAlert error={save.error} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <Badge variant="outline">{m.role === "admin" ? t("finder.admin") : t("finder.member")}</Badge>
            </span>
            <div className="flex flex-wrap gap-2">
              {!linked && (
                <Button type="submit" disabled={save.isPending || !form.formState.isDirty}>
                  {save.isPending && <Spinner data-icon="inline-start" />}
                  {t("common.save")}
                </Button>
              )}
            </div>
          </div>
        </form>
      </div>
    </Section>
  );
}

// Appearance is the look of this browser's console: light or dark, and
// the theme color, kept in this browser.
export function Appearance() {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const schemes = [
    { value: "system" as const, label: t("nav.system") },
    { value: "light" as const, label: t("nav.light") },
    { value: "dark" as const, label: t("nav.dark") },
  ];
  return (
    <Section title={t("nav.appearance")} description={t("accent.description")}>
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:gap-12">
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("accent.scheme")}</span>
          <Segmented items={schemes} value={theme} label={t("accent.scheme")} onChange={(v) => setTheme(v)} />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("accent.label")}</span>
          <AccentPicker />
        </div>
        <div className="flex h-10 items-center gap-2 md:ml-auto" aria-hidden="true">
          <Button size="sm" tabIndex={-1}>{t("accent.sample")}</Button>
          <Badge className="bg-brand-wash text-brand-ink">{t("accent.selected")}</Badge>
          <span className="text-sm text-link underline decoration-primary decoration-2 underline-offset-4">{t("accent.link")}</span>
        </div>
      </div>
    </Section>
  );
}
