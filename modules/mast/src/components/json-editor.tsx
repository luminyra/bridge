import { CopyButton } from "@luminyra/console/copy-button";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { Button } from "@luminyra/console/ui/button";
import { Spinner } from "@luminyra/console/ui/spinner";
import { Textarea } from "@luminyra/console/ui/textarea";
import { Unsaved } from "@luminyra/console/unsaved";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { CodeBlock } from "@/components/diff-view";
import { Note } from "@/components/note";

// JSONEditor edits a document as text. It says at once where the text is
// no JSON; whether mast takes it shows when it is saved. What was typed stays
// when the document changes meanwhile, and is saved with the source it was typed
// over, by which onSave can tell that.
export function JSONEditor<S>({ text, source, label, readOnly, onSave }: { text: string; source: S; label: string; readOnly?: boolean; onSave: (text: string, source: S) => Promise<unknown> }) {
  const { t } = useTranslation();
  const [edit, setEdit] = useState<{ value: string; text: string; source: S } | null>(null);
  const value = edit?.value ?? text;
  const moved = !!edit && edit.text !== text;
  const type = (value: string) => {
    const from = edit ?? { text, source };
    setEdit(value === from.text ? null : { ...from, value });
  };
  const save = useMutation({
    mutationFn: () => onSave(value, moved ? edit.source : source),
    meta: { inline: true },
    onSuccess: () => {
      setEdit(null);
      toast.success(t("draft.savedTo"));
    },
  });
  if (readOnly) {
    return (
      <div className="-mx-6 flex flex-col gap-3">
        <div className="self-end px-6">
          <CopyButton value={text} />
        </div>
        <CodeBlock text={text} label={label} />
      </div>
    );
  }
  let broken = "";
  try {
    JSON.parse(value);
  } catch (e) {
    broken = (e as Error).message;
  }
  const dirty = !!edit;
  return (
    <div className="flex flex-col gap-4">
      <Unsaved dirty={dirty} />
      {moved && !save.isPending && <Note tone="warning">{t("draft.movedMeanwhile")}</Note>}
      <Textarea aria-label={label} aria-invalid={!!broken} value={value} readOnly={save.isPending} spellCheck={false} onChange={(e) => type(e.target.value)} className="min-h-80 font-mono text-[12.5px]! leading-5 [tab-size:2]" />
      <ErrorAlert error={broken ? t("draft.notJSON", { reason: broken }) : save.error} onDone={save.reset} />
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={!dirty || !!broken || save.isPending} onClick={() => save.mutate()}>
          {save.isPending && <Spinner />}
          {t("draft.save")}
        </Button>
        {dirty && (
          <Button variant="ghost" disabled={save.isPending} onClick={() => { setEdit(null); save.reset(); }}>
            {t("common.discard")}
          </Button>
        )}
        <span className="ml-auto">
          <CopyButton value={value} />
        </span>
      </div>
    </div>
  );
}
