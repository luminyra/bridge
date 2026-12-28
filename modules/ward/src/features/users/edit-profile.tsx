import { zodResolver } from "@hookform/resolvers/zod";
import { FormDialog } from "@luminyra/console/form-dialog";
import { FormField } from "@luminyra/console/form-field";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { Pencil } from "lucide-react";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { api, appPath, enc, type User } from "@/lib/api";
import { pictureSource } from "@/lib/profile";
import { picture } from "@/lib/schemas";

const schema = z.object({ displayName: z.string().trim(), picture });
const valuesOf = (u: User) => ({ displayName: u.displayName ?? "", picture: u.picture ?? "" });

export function EditProfile({ app, user, template, sharedWith }: { app: string; user: User; template?: string; sharedWith: string[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const original = useRef(valuesOf(user));
  const form = useForm({ resolver: zodResolver(schema), defaultValues: original.current });
  const [preview, setPreview] = useState("");
  const [failed, setFailed] = useState("");
  const src = pictureSource(form.watch("picture").trim(), template);
  return (
    <FormDialog
      form={form}
      trigger={<Button variant="outline"><Pencil />{t("users.editProfile")}</Button>}
      open={open}
      onOpenChange={(next) => {
        if (next) { original.current = valuesOf(user); form.reset(original.current); setPreview(""); setFailed(""); }
        setOpen(next);
      }}
      title={t("users.editProfile")}
      description={sharedWith.length ? t("users.sharedProfileHint", { apps: sharedWith.join(t("common.listComma")) }) : t("users.editProfileHint")}
      onSubmit={async (v) => {
        const changes = Object.fromEntries(Object.entries(v).filter(([key, value]) => original.current[key as keyof typeof v] !== value));
        if (Object.keys(changes).length) await api.post(appPath(app, "/users/" + enc(user.userId) + ":update"), changes);
      }}
    >
      <FormField control={form.control} name="displayName" label={t("users.displayName")}>
        {(field) => <Input {...field} autoComplete="off" />}
      </FormField>
      <FormField control={form.control} name="picture" label={t("users.picture")} description={t("users.pictureHint")}>
        {(field) => <Input {...field} autoComplete="off" spellCheck={false} />}
      </FormField>
      {src && (preview !== src ? <Button variant="outline" size="sm" type="button" className="w-fit" onClick={() => { setFailed(""); setPreview(src); }}>{t("users.previewPicture")}</Button> : failed === src ? <p role="status" className="text-sm text-muted-foreground">{t("users.pictureUnavailable")}</p> : <img src={src} alt={t("users.previewPicture")} referrerPolicy="no-referrer" className="size-14 rounded-full object-cover" onError={() => setFailed(src)} />)}
    </FormDialog>
  );
}
