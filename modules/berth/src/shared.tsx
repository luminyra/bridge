import { useHost } from "@luminyra/console/embed";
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
export function useRead<T>(path: string) {
  const api = useAPI();
  const host = useHost();
  return useQuery(
    {
      queryKey: [path],
      queryFn: ({ signal }) => host?.probe?.<T>("/v1/" + path) ?? api.request<T>(path, "GET", undefined, signal),
      refetchInterval: path.includes("approvals?") ? 30000 : false,
    },
    api.client,
  );
}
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
  async function run(action: () => Promise<unknown>, success = t("已保存", "Saved")) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    clearFeedback();
    try {
      await action();
      setMessage(success);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
      return false;
    } finally {
      await api.refresh();
      lock.current = false;
      setBusy(false);
    }
  }
  return {
    busy,
    run,
    error,
    clearFeedback,
    feedback: error ? (
      <p role="alert" className="text-destructive">
        {error.message}
      </p>
    ) : busy || message ? (
      <p role="status" className="text-xs text-muted-foreground">
        {busy ? t("提交中…", "Saving…") : message}
      </p>
    ) : null,
  };
}
export const panel = "grid min-w-0 content-start gap-4 rounded-xl border bg-card p-4 wrap-anywhere sm:p-5";
export const row = "flex flex-wrap items-center gap-2";
export const field = "rounded-lg border bg-background px-3 py-2 text-sm";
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
