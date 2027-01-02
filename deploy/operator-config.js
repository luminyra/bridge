// Shared by Vite and the njs CLI bundled in the nginx image. Never put this
// operator file under the public web root. Only the generated client config is public.
export function validAppIDs(value) {
  return Array.isArray(value) && value.every((id) => typeof id === "string" && id.length > 0 && !/[^a-zA-Z0-9._~-]/.test(id));
}

export default function operatorConfig(raw, names, preview) {
  function reject(field, reason) {
    throw new Error("deck.json: " + field + " " + reason);
  }
  function object(value, field, keys) {
    if (!value || typeof value !== "object" || Array.isArray(value)) reject(field, "must be an object");
    for (const key of Object.keys(value)) if (!keys.includes(key)) reject(field + "." + key, "is unknown");
    return value;
  }
  function string(value, field, pattern) {
    if (typeof value !== "string" || !value || /[^!-~]/.test(value) || !pattern.test(value)) reject(field, "has an invalid value");
    return value;
  }
  const address = /^https?:\/\/(?:[a-zA-Z0-9.-]+|\[[a-fA-F0-9:]+\])(?::[0-9]+)?(?:\/[a-zA-Z0-9._~%/-]*)?$/;
  const id = /^[a-zA-Z0-9._~-]+$/;
  const cfg = object(raw, "root", ["issuer", "client_id", "internal_app_ids", "look_domain", "upstream_ca_file", "mcp", "services"]);
  if (!preview || cfg.issuer !== undefined) string(cfg.issuer, "issuer", address);
  if (!preview || cfg.client_id !== undefined) string(cfg.client_id, "client_id", id);
  if (cfg.internal_app_ids !== undefined && !validAppIDs(cfg.internal_app_ids)) reject("internal_app_ids", "must be an array of app IDs");
  if (cfg.look_domain !== undefined) string(cfg.look_domain, "look_domain", /^[a-zA-Z0-9.-]+$/);
  if (cfg.upstream_ca_file !== undefined) string(cfg.upstream_ca_file, "upstream_ca_file", /^\/[a-zA-Z0-9._/-]+$/);
  if (cfg.mcp !== undefined) {
    const mcp = object(cfg.mcp, "mcp", ["upstream", "public_url"]);
    string(mcp.upstream, "mcp.upstream", /^https?:\/\/(?:[a-zA-Z0-9.-]+|\[[a-fA-F0-9:]+\])(?::[0-9]+)?\/?$/);
    string(mcp.public_url, "mcp.public_url", /^https?:\/\/(?:[a-zA-Z0-9.-]+|\[[a-fA-F0-9:]+\])(?::[0-9]+)?(?:\/[a-zA-Z0-9_~-][a-zA-Z0-9._~-]*)*\/mcp$/);
  }
  const services = object(cfg.services, "services", names);
  if (!Object.keys(services).length) reject("services", "must have at least one entry");
  for (const name of Object.keys(services)) {
    const path = "services." + name;
    const fields = ["upstream", "tls_name", "client_id"];
    if (name === "weir") fields.push("public_url");
    if (name === "crate" || name === "lark") fields.push("file_origins");
    const s = object(services[name], path, fields);
    if (!preview || s.upstream !== undefined) string(s.upstream, path + ".upstream", address);
    if (s.tls_name !== undefined) string(s.tls_name, path + ".tls_name", /^[a-zA-Z0-9.-]+$/);
    if (s.client_id !== undefined) string(s.client_id, path + ".client_id", id);
    if (s.public_url !== undefined) string(s.public_url, path + ".public_url", /^https:\/\/[A-Za-z0-9.-]+(:[0-9]+)?(\/[A-Za-z0-9/_.~-]*)?$/);
    if (s.file_origins !== undefined) {
      if (!Array.isArray(s.file_origins)) reject(path + ".file_origins", "must be an array");
      for (const origin of s.file_origins) string(origin, path + ".file_origins", /^https?:\/\/[a-zA-Z0-9.-]+(?::[0-9]+)?\/?$/);
    }
  }
  return cfg;
}
