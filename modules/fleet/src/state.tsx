import { stateName, useText } from "./text";
import type { Agent } from "./api";

export function State({ agent }: { agent: Agent }) {
  const t = useText();
  const color = {
    running: "text-success",
    busy: "text-info",
    failed: "text-destructive",
    starting: "text-warning",
    stopping: "text-warning",
    stopped: "text-muted-foreground",
  };
  return (
    <span className={"inline-flex shrink-0 items-center gap-1.5 text-xs " + color[agent.status]}>
      <span className="size-1.5 rounded-full bg-current" />
      {stateName(t, agent.status)}
    </span>
  );
}
