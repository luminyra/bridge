import type { IdentityProvider } from "./api.ts";

// The kinds of provider the console sets up, with what is known of each.
export type Kind = "google" | "apple" | "oidc" | "wechat";

export const presets: Record<Kind, { id: string; name: string; issuer: string }> = {
  google: { id: "google", name: "Google", issuer: "https://accounts.google.com" },
  apple: { id: "apple", name: "Apple", issuer: "https://appleid.apple.com" },
  oidc: { id: "", name: "", issuer: "" },
  wechat: { id: "wechat", name: "微信", issuer: "" },
};

// Values are the form's: ward never tells a secret, so those start empty.
export interface Values {
  kind: Kind;
  id: string;
  name: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  teamId: string;
  keyId: string;
  privateKey: string;
  openAppId: string;
  openSecret: string;
  mpAppId: string;
  mpSecret: string;
  signUp: boolean;
  // mpScope and takePicture are kept as they were set; the form does not ask
  // for them.
  mpScope?: string;
  takePicture?: boolean;
}

export function valuesOf(p?: IdentityProvider): Values {
  const kind: Kind = !p ? "google" : p.kind === "wechat" ? "wechat" : p.issuer === presets.google.issuer ? "google" : p.issuer === presets.apple.issuer ? "apple" : "oidc";
  return { kind, id: p?.id ?? presets.google.id, name: p?.name ?? presets.google.name, issuer: p?.issuer ?? presets.google.issuer, clientId: p?.clientId ?? "", clientSecret: "", teamId: "", keyId: "", privateKey: "", openAppId: p?.wechat?.openAppId ?? "", openSecret: "", mpAppId: p?.wechat?.mpAppId ?? "", mpSecret: "", signUp: p?.wechat?.signUp ?? false, mpScope: p?.wechat?.mpScope, takePicture: p?.takePicture };
}

// providerRequest is the body of setIdentityProvider, with only what the
// kind takes: ward refuses a WeChat provider that names an issuer.
export function providerRequest(v: Values): Record<string, unknown> {
  const { id, name } = v;
  const kept = v.takePicture ? { takePicture: true } : {};
  if (v.kind === "wechat") {
    return {
      provider: { id, name, kind: "wechat", wechat: { openAppId: v.openAppId, mpAppId: v.mpAppId, mpScope: v.mpAppId ? (v.mpScope ?? "") : "", signUp: v.signUp }, ...kept },
      ...(v.openAppId ? { wechatOpenSecret: v.openSecret } : {}),
      ...(v.mpAppId ? { wechatMpSecret: v.mpSecret } : {}),
    };
  }
  const provider = { id, name, issuer: v.issuer, clientId: v.clientId, ...kept };
  return v.kind === "apple" ? { provider, teamId: v.teamId, keyId: v.keyId, privateKey: v.privateKey } : { provider, clientSecret: v.clientSecret };
}
