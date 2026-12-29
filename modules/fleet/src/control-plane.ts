export type ControlPlane = {
  mode: "leader" | "unavailable" | string;
  ready: boolean;
  epoch: number;
  since: string;
  reason?: string;
};

export function controlPlaneUnavailable(info?: { controlPlane?: ControlPlane }) {
  const state = info?.controlPlane;
  return !!state && (state.mode !== "leader" || !state.ready);
}
