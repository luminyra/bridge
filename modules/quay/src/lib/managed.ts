import { applyPatch, filled, isObj, num, objs, type Obj, str } from "./spec.ts";

export function platformValues(name = "", spec: Obj = {}) {
  return { name, original: name, minimum: str(spec, "minimum"), recommended: str(spec, "recommended"), upgrade_url: str(spec, "upgrade_url") };
}

export function policyValues(s: Obj) {
  const platforms = isObj(s.platforms) ? Object.entries(s.platforms) : [];
  return {
    name: str(s, "name"),
    platform_header: str(s, "platform_header"),
    version_header: str(s, "version_header"),
    platform_query: str(s, "platform_query"),
    version_query: str(s, "version_query"),
    unversioned: str(s, "unversioned"),
    unknown_platform: str(s, "unknown_platform"),
    upgrade_url: str(s, "upgrade_url"),
    platforms: platforms.length ? platforms.map(([name, p]) => platformValues(name, isObj(p) ? p : {})) : [platformValues()],
  };
}

export function policyPatch({ platforms, ...settings }: ReturnType<typeof policyValues>, base: Obj) {
  const before = isObj(base.platforms) ? base.platforms : {};
  return {
    ...settings,
    platforms: Object.fromEntries(platforms.map(({ name, original, ...versions }) => {
      const old = before[original];
      return [name, applyPatch(isObj(old) ? old : {}, versions)];
    })),
  };
}

export function keyValues(k: Obj = {}, index = -1) {
  return { index, id: str(k, "id"), secret: str(k, "secret"), subject: str(k, "subject") };
}

// keysPatch keeps the settings of a signing key that the form does not show,
// such as its tenant and scopes, with that key when its ID changes.
export function keysPatch(rows: ReturnType<typeof keyValues>[], before: Obj[]) {
  return rows.filter(filled).map(({ index, ...key }) => applyPatch(before[index] ?? {}, key));
}

export function siteValues(s: Obj = {}, index = -1) {
  return {
    index, host: str(s, "host"), method: str(s, "method"), path: str(s, "path"),
    action: str(s, "action") || "deny", status: str(s, "status"), max_body_bytes: str(s, "max_body_bytes"),
    rewrite: s.action === "gateway" ? str(s, "target") : "", prefix: str(s, "prefix"), strip: str(s, "strip"),
    target: s.action === "redirect" ? str(s, "target") : "", append_path: s.append_path === true, trim_slash: s.trim_slash === true, drop_query: s.drop_query === true,
  };
}

export function setValues(s: Obj) {
  const sites = objs(s, "sites");
  return { name: str(s, "name"), max_body_bytes: str(s, "max_body_bytes"), sites: sites.length ? sites.map(siteValues) : [siteValues()] };
}

export function setPatch(v: ReturnType<typeof setValues>, base: Obj) {
  // Several ordered rules can match the same host. Keep hidden fields with
  // their original rule even after a move or deletion.
  const before = objs(base, "sites");
  return {
    name: v.name,
    max_body_bytes: num(v.max_body_bytes),
    sites: v.sites.map(({ index, action, host, method, path, status, max_body_bytes, rewrite, prefix, strip, target, append_path, trim_slash, drop_query }) => {
      const redirect = action === "redirect";
      return applyPatch(before[index] ?? {}, {
        action, host, method, path, max_body_bytes: num(max_body_bytes),
        status: action === "gateway" ? undefined : num(status),
        target: redirect ? target : action === "gateway" ? rewrite : undefined,
        prefix: action === "gateway" ? prefix : undefined,
        strip: redirect && append_path ? strip : undefined,
        append_path: redirect && append_path || undefined,
        trim_slash: redirect && append_path && trim_slash || undefined,
        drop_query: redirect && drop_query || undefined,
      });
    }),
  };
}
