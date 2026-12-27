import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { useEffect, useRef, useState } from "react";
import { machinePattern, type Agent, type Config, type Info } from "./api";

export type Dialog = { action: "create" } | { action: "edit" | "stop" | "restart" | "delete"; agent: Agent };
const labels = { create: "新建", edit: "编辑", stop: "停止", restart: "重启", delete: "删除" };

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
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const a = modal.action === "create" ? undefined : modal.agent;
  const [node, setNode] = useState(a?.node ?? "");
  const [model, setModel] = useState(a?.model ?? info.models[0] ?? "");
  const [template, setTemplate] = useState(a?.template ?? "");
  const nodes = info.nodes ?? [];
  const matching = (target: string) => nodes.filter((n) => n.online && (target === "auto" || target === n.id));
  const modelsFor = (target: string) =>
    target ? info.models.filter((m) => matching(target).some((n) => n.models?.includes(m))) : info.models;
  const models = modelsFor(node);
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
              名称
              <Input required name="name" pattern=".*\S.*" defaultValue={a?.name} placeholder="例如，代码审阅" />
            </label>
            {(nodes.length > 0 || node) && (
              <label className="grid min-w-0 gap-1.5">
                执行节点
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
                  <option value="">本机</option>
                  <option value="auto">自动调度 · 远程节点</option>
                  {node && node !== "auto" && !nodes.some((n) => n.id === node) && (
                    <option disabled value={node}>
                      {node} · 不可用
                    </option>
                  )}
                  {nodes.map((n) => (
                    <option key={n.id} disabled={!n.online} value={n.id}>
                      {n.id} · {n.online ? n.active + " / " + n.capacity : "离线"}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="grid min-w-0 gap-1.5">
              模型
              <select
                required
                name="model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="control h-10 w-full min-w-0 px-3"
              >
                {!models.includes(model) && (
                  <option disabled value={model}>
                    {model ? model + " · 不可用" : "暂无可用模型"}
                  </option>
                )}
                {models.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-1.5">
              执行环境
              <select
                name="template"
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
                className="control h-10 w-full min-w-0 px-3"
              >
                <option value="">只读工作目录</option>
                {template && !templates.includes(template) && (
                  <option disabled value={template}>
                    {template} · 不可用
                  </option>
                )}
                {templates.map((t) => (
                  <option key={t} value={t}>
                    Atoll 沙箱 · {t}
                  </option>
                ))}
                {!templates.length && !template && <option disabled>当前组合没有可用沙箱</option>}
              </select>
            </label>
            {template ? (
              <p className="text-xs text-muted-foreground">
                命令与文件操作在独立沙箱的 /work 中运行。Berth 插件通过执行节点调用。停止或重启会释放沙箱，请提前保存结果。
              </p>
            ) : (
              <label className="grid min-w-0 gap-1.5">
                工作目录
                <Input
                  required
                  name="workspace"
                  key={node}
                  defaultValue={a && !a.template && (a.node ?? "") === node ? a.workspace : node ? "." : info.root}
                />
                <span className="text-xs wrap-anywhere text-muted-foreground">
                  {node
                    ? "相对于执行节点的根目录，例如 . 或 projects/demo。请确保目标节点上已有此目录。"
                    : "使用此根目录下的绝对路径 · " + info.root}
                </span>
              </label>
            )}
            {berth && (
              <label className="grid min-w-0 gap-1.5">
                Berth 机器 ID（可选）
                <Input
                  name="berthMachineId"
                  pattern={machinePattern}
                  autoComplete="off"
                  defaultValue={a?.berthMachineId}
                  placeholder="machine_UUID"
                  title="请填写 machine_ 开头的 Ward 机器 ID（小写 UUID）"
                />
                <span className="text-xs text-muted-foreground">
                  在执行节点用 fleet enroll 登记后，填入返回的公开机器 ID。请勿填入密钥。更改或清空 ID 不会撤销原机器的授权。
                </span>
              </label>
            )}
            {!valid ? (
              <p role="alert" className="text-xs text-destructive">
                当前组合不可用，请重新选择执行节点、模型或环境。
              </p>
            ) : (
              node && (
                <p className="text-xs text-muted-foreground">
                  匹配 {eligible.length} 个在线节点 · {eligible.filter((n) => n.active < n.capacity).length} 个有空位
                </p>
              )
            )}
          </>
        ) : (
          <p className="wrap-anywhere">
            确定{labels[modal.action]}「{a!.name}」吗？
            {modal.action === "delete"
              ? "将删除配置，保留磁盘上的 Keel 会话记录。"
              : a?.template
                ? "将中断当前任务并释放沙箱，沙箱内文件可能丢失。"
                : "当前任务可能会被中断。"}
            {modal.action === "delete" && a?.berthMachineId && "删除不会撤销该机器在 Berth 的授权。"}
          </p>
        )}
        {error && (
          <p role="alert" className="wrap-anywhere text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button disabled={waiting} type="button" variant="outline" onClick={close}>
            取消
          </Button>
          <Button disabled={waiting || (edit && !valid)} type="submit" variant={edit ? "default" : "danger"}>
            {waiting ? "处理中…" : edit ? "保存" : labels[modal.action]}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
