// njs writes data for the entrypoint's read loop. No generated shell is executed.
import fs from "fs";
import operatorConfig from "./operator-config.js";
const names = JSON.parse(fs.readFileSync("/etc/nginx/deck/names.json", "utf8"));
const cfg = operatorConfig(JSON.parse(fs.readFileSync("/etc/deck/deck.json", "utf8")), names, false);
function setting(name, value) {
  console.log(name + "=" + (value || ""));
}
setting("WARD_ISSUER", cfg.issuer);
setting("DECK_APP", cfg.client_id);
setting("DECK_INTERNAL_APP_IDS", (cfg.internal_app_ids || []).join(" "));
setting("LOOK_DOMAIN", cfg.look_domain);
setting("UPSTREAM_CA_FILE", cfg.upstream_ca_file);
setting("MCP_SERVER", cfg.mcp && cfg.mcp.upstream);
for (const name of names) {
  const s = cfg.services[name] || {};
  setting(name.toUpperCase() + "_SERVER", s.upstream);
  setting(name.toUpperCase() + "_APP", s.client_id);
  setting(name.toUpperCase() + "_TLS_NAME", s.tls_name);
  if (name === "weir") setting("WEIR_PUBLIC_URL", s.public_url);
  if (name === "crate" || name === "lark") setting(name.toUpperCase() + "_FILES", (s.file_origins || []).join(" "));
}
