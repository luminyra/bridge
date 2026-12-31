import { useTranslation } from "react-i18next";
import type { Agent } from "./api";

export function useText() {
  const zh = useTranslation().i18n.language.startsWith("zh");
  return (chinese: string, english: string) => zh ? chinese : english;
}

const states = {
  stopped: ["已停止", "Stopped"],
  starting: ["启动中", "Starting"],
  running: ["运行中", "Running"],
  busy: ["执行中", "Busy"],
  stopping: ["停止中", "Stopping"],
  failed: ["异常", "Failed"],
} as const;

type Text = ReturnType<typeof useText>;
export const stateName = (t: Text, status: Agent["status"]) => t(states[status][0], states[status][1]);
export const recoveryName = (t: Text, state: NonNullable<Agent["recovery"]>["state"]) =>
  state === "waiting" ? t("等待自动恢复", "Waiting to restart") : t("已暂停自动恢复", "Automatic restart paused");
export const destination = (t: Text, node?: string) =>
  !node || node === "local" ? t("本机", "Local") : node === "auto" ? t("自动调度", "Automatic") : node;
