import { useText } from "./text";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { useEffect, useRef, useState } from "react";
import { machinePattern, type Agent, type Config, type Info } from "./api";

export type Dialog = { action: "create" } | { action: "edit" | "stop" | "restart" | "delete"; agent: Agent };

export function Editor({
  modal,
  berth,
  info,
  close,
  submit,
  waiting,
  error,
}: {
  modal: Dialog;
  berth: boolean;
  info: Info;
  close: () => void;
  submit: (body?: Config) => void;
  waiting: boolean;
  error?: string;
}) {
  const t = useText();
  const labels = { create: t("新建", "New"), edit: t("编辑", "Edit"), stop: t("停止", "Stop"), restart: t("重启", "Restart"), delete: t("删除", "Delete") };
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const a = modal.action === "create" ? undefined : modal.agent;
  const [node, setNode] = useState(a?.node ?? "");
  const [model, setModel] = useState(a?.model ?? info.models[0] ?? "");
  const [template, setTemplate] = useState(a?.template ?? "");
  // An environment switch unmounts the input. Keep independent drafts for
  // each execution root, including an intentionally cleared field.
  const [workspaces, setWorkspaces] = useState<Record<string, string>>(
    a && !a.template ? { [a.node ?? ""]: a.workspace } : {},
  );
  const nodes = info.nodes ?? [];
  const matching = (target: string) => nodes.filter((n) => n.online && (target === "auto" || target === n.id));
  const modelsFor = (target: string) =>
    target ? info.models.filter((m) => matching(target).some((n) => n.models?.includes(m))) : info.models;
  const models = modelsFor(node);
  // A configured worker can be offline while its saved agent is renamed
  // or unlinked. New placements still require a matching online worker.
  const keepPlacement = !!a && !a.template && !template && !!node && node === a.node &&
    model === a.model && info.models.includes(model) &&
    nodes.some((n) => !n.online && (node === "auto" || node === n.id));
  if (keepPlacement && !models.includes(model)) models.push(model);
  const workers = matching(node).filter((n) => n.models?.includes(model));
  const templates = node ? [...new Set(workers.flatMap((n) => n.templates ?? []))] : (info.templates ?? []);
  const eligible = workers.filter((n) => !template || n.templates?.includes(template));
  const valid = models.includes(model) && (!template || templates.includes(template));
  const edit = modal.action === "create" || modal.action === "edit";
  return (
    <dialog
      ref={ref}
      onCancel={(e) => (waiting ? e.preventDefault() : close())}
      aria-labelledby="fleet-modal"
      className="m-auto w-[min(440px,94vw)] rounded-2xl bg-card p-6 text-foreground shadow-xl backdrop:bg-black/35"
    >
      <form
        className="grid min-w-0 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const field = (key: string) => String(data.get(key)).trim();
          if (edit && !valid) return;
          const berthMachineId = berth ? field("berthMachineId") : a?.berthMachineId;
          submit(
            edit
              ? {
                  name: field("name"),
                  workspace: template ? "/work" : field("workspace"),
                  model,
                  ...(node && { node }),
                  ...(berthMachineId && { berthMachineId }),
                  ...(template && { template }),
                }
              : undefined,
          );
        }}
      >
        <h2 id="fleet-modal" className="text-lg font-semibold">
          {labels[modal.action]} Agent
        </h2>
        {edit ? (
          <>
            <label className="grid gap-1.5">
              {t("名称", "Name")}
              <Input required name="name" pattern=".*\S.*" defaultValue={a?.name} placeholder={t("例如，代码审阅", "For example, Code review")} />
            </label>
            {(nodes.length > 0 || node) && (
              <label className="grid min-w-0 gap-1.5">
                {t("执行节点", "Worker")}
                <select
                  name="node"
                  value={node}
                  className="control h-10 w-full min-w-0 px-3"
                  onChange={(e) => {
                    const target = e.target.value;
                    setNode(target);
                    const supported = modelsFor(target);
                    if (!supported.includes(model)) setModel(supported[0] ?? "");
                  }}
                >
                  <option value="">{t("本机", "Local")}</option>
                  <option value="auto">{t("自动调度 · 远程节点", "Automatic · Remote workers")}</option>
                  {node && node !== "auto" && !nodes.some((n) => n.id === node) && (
                    <option disabled value={node}>
                      {node}{t(" · 不可用", " · Unavailable")}
                    </option>
                  )}
                  {nodes.map((n) => (
                    <option key={n.id} disabled={!n.online} value={n.id}>
                      {n.id} · {n.online ? n.active + " / " + n.capacity : t("离线", "Offline")}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="grid min-w-0 gap-1.5">
              {t("模型", "Model")}
              <select
                required
                name="model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="control h-10 w-full min-w-0 px-3"
              >
                {!models.includes(model) && (
                  <option disabled value={model}>
                    {model ? model + t(" · 不可用", " · Unavailable") : t("暂无可用模型", "No models available")}
                  </option>
                )}
                {models.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-1.5">
              {t("执行环境", "Environment")}
              <select
                name="template"
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
                className="control h-10 w-full min-w-0 px-3"
              >
                <option value="">{t("只读工作目录", "Read-only workspace")}</option>
                {template && !templates.includes(template) && (
                  <option disabled value={template}>
                    {template}{t(" · 不可用", " · Unavailable")}
                  </option>
                )}
                {templates.map((templateName) => (
                  <option key={templateName} value={templateName}>
                    {t("Atoll 沙箱 · ", "Atoll sandbox · ")}{templateName}
                  </option>
                ))}
                {!templates.length && !template && <option disabled>{t("当前组合没有可用沙箱", "No sandbox available for this combination")}</option>}
              </select>
            </label>
            {template ? (
              <p className="text-xs text-muted-foreground">
                {t("命令与文件操作在独立沙箱的 /work 中运行。Berth 插件通过执行节点调用。停止或重启会释放沙箱，请提前保存结果。", "Commands and file operations run in /work in an isolated sandbox. Berth plugins run through the worker. Save your results before stopping or restarting, which releases the sandbox.")}
              </p>
            ) : (
              <label className="grid min-w-0 gap-1.5">
                {t("工作目录", "Workspace")}
                <Input
                  required
                  name="workspace"
                  value={Object.hasOwn(workspaces, node) ? workspaces[node] : node ? "." : info.root}
                  onChange={(e) => setWorkspaces({ ...workspaces, [node]: e.target.value })}
                />
                <span className="text-xs wrap-anywhere text-muted-foreground">
                  {node
                    ? t("相对于执行节点的根目录，例如 . 或 projects/demo。请确保目标节点上已有此目录。", "Use an existing path relative to the worker root, such as . or projects/demo.")
                    : t("使用此根目录下的绝对路径 · ", "Use an absolute path under this root · ") + info.root}
                </span>
              </label>
            )}
            {berth && (
              <label className="grid min-w-0 gap-1.5">
                {t("Berth 机器 ID（可选）", "Berth machine ID (optional)")}
                <Input
                  name="berthMachineId"
                  pattern={machinePattern}
                  autoComplete="off"
                  defaultValue={a?.berthMachineId}
                  placeholder="machine_UUID"
                  title={t("请填写 machine_ 开头的 Ward 机器 ID（小写 UUID）", "Enter the Ward machine ID (machine_ followed by a lowercase UUID)")}
                />
                <span className="text-xs text-muted-foreground">
                  {t("在执行节点用 fleet enroll 登记后，填入返回的公开机器 ID。请勿填入密钥。更改或清空 ID 不会撤销原机器的授权。", "Enter the public machine ID returned by fleet enroll on the worker. Never enter a secret. Changing or clearing this ID leaves the previous machine’s grants intact.")}
                </span>
              </label>
            )}
            {!valid ? (
              <p role="alert" className="text-xs text-destructive">
                {t("当前组合不可用，请重新选择执行节点、模型或环境。", "Choose another worker, model or environment. This combination is unavailable.")}
              </p>
            ) : (
              node && (
                <p className="text-xs text-muted-foreground">
                  {eligible.length === 0 && keepPlacement
                    ? t("节点离线，可保存配置，启动前请等待节点上线。", "Worker offline. You can save settings and start the agent when the worker reconnects.")
                    : t(`匹配 ${eligible.length} 个在线节点 · ${eligible.filter((n) => n.active < n.capacity).length} 个有空位`,
                        `Matching online workers: ${eligible.length} · With capacity: ${eligible.filter((n) => n.active < n.capacity).length}`)}
                </p>
              )
            )}
          </>
        ) : (
          <p className="wrap-anywhere">
            {t(`确定${labels[modal.action]}「${a!.name}」吗？`, `${labels[modal.action]} “${a!.name}”? `)}
            {modal.action === "delete"
              ? t("将删除配置，保留磁盘上的 Keel 会话记录。", "The configuration will be deleted. Keel session records will stay on disk.")
              : a?.template
                ? t("将中断当前任务并释放沙箱，沙箱内文件可能丢失。", "This interrupts the task and releases the sandbox. Files in it may be lost.")
                : t("当前任务可能会被中断。", "This may interrupt the current task.")}
            {modal.action === "delete" && a?.berthMachineId && t("删除不会撤销该机器在 Berth 的授权。", " Deleting this agent leaves its Berth grants intact.")}
          </p>
        )}
        {error && (
          <p role="alert" className="wrap-anywhere text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button disabled={waiting} type="button" variant="outline" onClick={close}>
            {t("取消", "Cancel")}
          </Button>
          <Button disabled={waiting || (edit && !valid)} type="submit" variant={edit ? "default" : "danger"}>
            {waiting ? t("处理中…", "Working…") : edit ? t("保存", "Save") : labels[modal.action]}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
