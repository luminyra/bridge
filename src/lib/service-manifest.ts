import { z } from "zod";

/** The way a service is presented from an application's service list. */
export const serviceEntryModes = ["native", "embedded", "external"] as const;
export type ServiceEntryMode = (typeof serviceEntryModes)[number];

/** The ownership boundary a service belongs to. */
export const serviceCategories = ["platform", "business", "developer"] as const;
export type ServiceCategory = (typeof serviceCategories)[number];

const allowedURL = z.string().min(1).refine(isServiceURL, "Expected a relative URL or a secure service URL");

export const serviceEntrySchema = z.object({
  mode: z.enum(serviceEntryModes),
  url: z.string().min(1).optional(),
  pluginId: z.string().min(1).optional(),
}).superRefine((entry, ctx) => {
  if ((entry.mode === "embedded" || entry.mode === "external") && !entry.url) {
    ctx.addIssue({ code: "custom", path: ["url"], message: `${entry.mode} services require an entry URL` });
  }
  if (entry.mode === "native" && entry.url) {
    ctx.addIssue({ code: "custom", path: ["url"], message: "native services use their Deck module instead of an entry URL" });
  }
  if (entry.mode === "embedded" && entry.pluginId) {
    ctx.addIssue({ code: "custom", path: ["pluginId"], message: "embedded services do not use a plugin id" });
  }
  if (entry.mode === "external" && entry.pluginId) {
    ctx.addIssue({ code: "custom", path: ["pluginId"], message: "external services do not use a plugin id" });
  }
  if (entry.url && !isServiceURL(entry.url)) {
    ctx.addIssue({ code: "custom", path: ["url"], message: "Expected a relative URL or a secure service URL" });
  }
});

export const serviceManifestSchema = z.object({
  serviceId: z.string().min(1),
  displayName: z.string().min(1),
  category: z.enum(serviceCategories),
  entry: serviceEntrySchema,
  requiredPermissions: z.array(z.string().min(1)),
  supportedAppScope: z.array(z.string().min(1)),
  healthCheck: allowedURL.optional(),
  auditEventNamespace: z.string().min(1).optional(),
  contextProtocolVersion: z.literal("v1").default("v1"),
});

export type DeckServiceManifest = z.infer<typeof serviceManifestSchema>;

/** Parse an untrusted manifest received from configuration or a service registry. */
export function parseServiceManifest(value: unknown): DeckServiceManifest {
  return serviceManifestSchema.parse(value);
}

/** Validate a manifest without throwing, useful when listing optional services. */
export function safeParseServiceManifest(value: unknown) {
  return serviceManifestSchema.safeParse(value);
}

export interface DeckServiceContext {
  appId: string;
  userId?: string;
  locale: string;
  timezone: string;
  permissions: string[];
  traceId: string;
  contextVersion: "v1";
}

export const serviceContextSchema = z.object({
  appId: z.string().min(1),
  userId: z.string().min(1).optional(),
  locale: z.string().min(2),
  timezone: z.string().min(1),
  permissions: z.array(z.string().min(1)),
  traceId: z.string().min(1),
  contextVersion: z.literal("v1"),
});

export type DeckServiceContextInput = Omit<DeckServiceContext, "traceId" | "contextVersion"> & { traceId?: string };

/** Build the public context passed to an embedded or external service. */
export function createServiceContext(input: DeckServiceContextInput): DeckServiceContext {
  const traceId = input.traceId || globalThis.crypto?.randomUUID?.() || `deck-${Date.now().toString(36)}`;
  return serviceContextSchema.parse({ ...input, traceId, contextVersion: "v1" });
}

/** Encode public context for a service URL without placing credentials in the URL. */
export function encodeServiceContext(context: DeckServiceContext): string {
  const bytes = new TextEncoder().encode(JSON.stringify(context));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** Add the public Deck context to an external service URL. */
export function appendServiceContext(url: string, context: DeckServiceContext): string {
  const absolute = new URL(url, "https://deck.invalid");
  absolute.searchParams.set("deck_context", encodeServiceContext(context));
  if (url.startsWith("/")) return `${absolute.pathname}${absolute.search}${absolute.hash}`;
  return absolute.toString();
}

/** Message names shared by Deck and controlled embedded services. */
export const deckServiceEvents = [
  "deck.service.ready",
  "deck.service.resize",
  "deck.service.navigate",
  "deck.service.error",
  "deck.service.audit",
] as const;
export type DeckServiceEventName = (typeof deckServiceEvents)[number];

/** Compare origins before accepting a postMessage from an embedded service. */
export function isTrustedServiceOrigin(origin: string, expectedURL: string | URL): boolean {
  if (!origin || origin === "null") return false;
  try {
    return new URL(origin).origin === new URL(expectedURL, "https://deck.invalid").origin;
  } catch {
    return false;
  }
}

function isServiceURL(value: string): boolean {
  if (value.startsWith("/")) {
    return !value.startsWith("//") && ![...value].some((character) => {
      const code = character.charCodeAt(0);
      return code < 0x20 || code === 0x7f;
    });
  }
  try {
    const url = new URL(value);
    return url.username === "" && url.password === "" && url.hash === "" &&
      (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)));
  } catch {
    return false;
  }
}
