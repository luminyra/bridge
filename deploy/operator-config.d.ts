import type { Name } from "../src/places.ts";
export interface OperatorConfig {
  issuer?: string;
  client_id?: string;
  internal_app_ids?: string[];
  look_domain?: string;
  upstream_ca_file?: string;
  mcp?: { upstream: string; public_url: string };
  services: Partial<Record<Name, { upstream?: string; tls_name?: string; client_id?: string; public_url?: string; file_origins?: string[] }>>;
}
export function validAppIDs(value: unknown): value is string[];
export default function operatorConfig(raw: unknown, names: readonly Name[], preview: boolean): OperatorConfig;
