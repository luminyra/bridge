import { ConfirmDialog } from "@luminyra/console/confirm-dialog";
import { useHost } from "@luminyra/console/embed";
import { Button } from "@luminyra/console/ui/button";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CircleDashed } from "lucide-react";
import type { Berth } from "./api";

export const Context = createContext<Berth>(null!);
export const useAPI = () => useContext(Context);
export function useText() {
  const zh = useTranslation().i18n.language.startsWith("zh");
  return (chinese: string, english: string) => (zh ? chinese : english);
}
export function useRead<T>(path: string, { enabled = true } = {}) {
  const api = useAPI();
  const host = useHost();
  return useQuery(
    {
      queryKey: [path],
      enabled,
      queryFn: ({ signal }) => host?.probe?.<T>("/v1/" + path) ?? api.request<T>(path, "GET", undefined, signal),
      refetchInterval: path.includes("approvals?") ? 30000 : false,
    },
    api.client,
  );
}
// usePages reads a list that answers page by page, with what goes through it.
export function usePages<T>(path: string) {
  const t = useText(), [tokens, setTokens] = useState([""]);
  const token = tokens.at(-1)!;
  const query = useRead<T & { nextPageToken?: string }>(path + (token && (path.includes("?") ? "&" : "?") + "pageToken=" + encodeURIComponent(token)));
  const next = query.data?.nextPageToken;
  return {
    query,
    pager: (tokens.length > 1 || next) && (
      <div className={row}>
        <Button size="sm" variant="outline" disabled={tokens.length === 1} onClick={() => setTokens((all) => all.slice(0, -1))}>{t("上一页", "Previous")}</Button>
        <span>{t("第 " + tokens.length + " 页", "Page " + tokens.length)}</span>
        <Button size="sm" variant="outline" disabled={!next || !!query.error || query.isFetching} onClick={() => { if (next) setTokens((all) => [...all, next]); }}>{t("下一页", "Next")}</Button>
      </div>
    ),
  };
}
// dataURL reads a file that the operator picked.
export function dataURL(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
// A change may answer with what to say of it.
type Change = () => Promise<unknown>;

export function useAction() {
  const api = useAPI(),
    t = useText();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<Error>(),
    [message, setMessage] = useState("");
  function clearFeedback() {
    setError(undefined);
    setMessage("");
  }
  const [question, setQuestion] = useState<{ description: string; label: string; action: Change; success?: string }>();
  async function execute(action: Change, success = t("已保存", "Saved")) {
    lock.current = true;
    setBusy(true);
    clearFeedback();
    try {
      const said = await action();
      setMessage(typeof said === "string" ? said : success);
    } finally {
      await api.refresh();
      lock.current = false;
      setBusy(false);
    }
  }
  async function run(action: Change, success?: string) {
    if (lock.current) return;
    try {
      await execute(action, success);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
      return false;
    }
  }
  function ask(description: string, label: string, action: Change, success?: string) {
    if (!lock.current) setQuestion({ description, label, action, success });
  }
  return {
    busy,
    run,
    ask,
    error,
    clearFeedback,
    feedback: (
      <>
        {question && (
          <ConfirmDialog open description={question.description} confirmLabel={question.label} invalidates={false} done={null}
            onOpenChange={(open) => { if (!open) setQuestion(undefined); }} onConfirm={() => execute(question.action, question.success)} />
        )}
        {error ? <p role="alert" className="text-destructive">{error.message}</p> : (busy || message) && (
          <p role="status" className="text-xs text-muted-foreground">{busy ? t("提交中…", "Saving…") : message}</p>
        )}
      </>
    ),
  };
}
export const panel = "grid min-w-0 content-start gap-4 rounded-xl border bg-card p-4 wrap-anywhere sm:p-5";
export const row = "flex flex-wrap items-center gap-2";
export const muted = "text-xs text-muted-foreground";
export const date = (iso: string) => (iso ? new Date(iso).toLocaleString() : "—");
export function State({ query, empty }: { query: { error: Error | null; isPending: boolean }; empty?: boolean }) {
  const t = useText();
  if (query.error)
    return (
      <p role="alert" className="text-destructive">
        {query.error.message}
      </p>
    );
  if (!empty && !query.isPending) return null;
  return (
    <div role="status" className="col-span-full flex items-center justify-center gap-2 rounded-xl border border-dashed p-8 text-muted-foreground">
      <CircleDashed size={16} className={query.isPending ? "animate-spin" : ""} />
      {query.isPending ? t("读取中…", "Loading…") : t("暂无记录", "No records")}
    </div>
  );
}
export function jsonObject(raw: string) {
  const v = JSON.parse(raw);
  if (v === null || typeof v !== "object" || Array.isArray(v)) throw new Error("Expected a JSON object");
  return v;
}
export function usePermission() {
  const t = useText();
  return {
    PERMISSION_UNSPECIFIED: t("继承", "Inherit"),
    PERMISSION_ALLOW: t("允许", "Allow"),
    PERMISSION_ASK: t("需审批", "Ask"),
    PERMISSION_DENY: t("禁止", "Deny"),
  } as Record<string, string>;
}
