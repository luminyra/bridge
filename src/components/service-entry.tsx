import { ExternalLink, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useApps } from "@/context/apps";
import { appendServiceContext, createServiceContext, isTrustedServiceOrigin } from "@/lib/service-manifest";
import type { Shown } from "@/context/services";

/** Draw a non-native service through the public Deck service contract. */
export function ServiceEntry({ service }: { service: Shown }) {
  const { t, i18n } = useTranslation();
  const { app, current } = useApps();
  const entry = service.manifest.entry;
  const appId = current?.appId ?? app;
  const context = useMemo(() => appId ? createServiceContext({
    appId,
    locale: i18n.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    permissions: [],
  }) : undefined, [appId, i18n.language]);

  if (!context) {
    return <EntryMessage title={t("serviceEntry.appRequired")} description={t("serviceEntry.appRequiredHint")} />;
  }
  if (entry.mode === "external") {
    return <ExternalEntry service={service} url={appendServiceContext(entry.url!, context)} />;
  }
  if (entry.mode === "embedded") {
    return <EmbeddedEntry service={service} url={appendServiceContext(entry.url!, context)} />;
  }
  return <EntryMessage title={t("serviceEntry.nativeOnly")} description={t("serviceEntry.nativeOnlyHint")} />;
}

function ExternalEntry({ service, url }: { service: Shown; url: string }) {
  const { t } = useTranslation();
  return (
    <section className="deck-surface flex flex-col gap-3 p-5" aria-labelledby="service-entry-title">
      <div className="flex items-start gap-3">
        <ExternalLink className="mt-0.5 size-5 text-muted-foreground" aria-hidden />
        <div className="min-w-0">
          <h2 id="service-entry-title" className="text-section">{t("serviceEntry.externalTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("serviceEntry.externalHint", { name: t(`services.${service.name}.name`) })}</p>
        </div>
      </div>
      <a className="inline-flex h-9 w-fit items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground shadow-button hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-brand-ink" href={url} target="_blank" rel="noreferrer">
        {t("serviceEntry.openExternal")}
        <ExternalLink className="size-4" aria-hidden />
      </a>
      <p className="break-all text-xs text-muted-foreground">{t("serviceEntry.contextHint")}</p>
    </section>
  );
}

function EmbeddedEntry({ service, url }: { service: Shown; url: string }) {
  const { t } = useTranslation();
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(640);
  const [error, setError] = useState(false);
  const originURL = useMemo(() => new URL(url, window.location.href), [url]);

  useEffect(() => {
    const receive = (event: MessageEvent<unknown>) => {
      if (event.source !== frame.current?.contentWindow || !isTrustedServiceOrigin(event.origin, originURL)) return;
      if (!event.data || typeof event.data !== "object") return;
      const message = event.data as { type?: unknown; height?: unknown; message?: unknown };
      if (message.type === "deck.service.resize" && typeof message.height === "number" && Number.isFinite(message.height)) {
        setHeight(Math.min(1200, Math.max(320, Math.round(message.height))));
      }
      if (message.type === "deck.service.error") setError(true);
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [originURL]);

  return (
    <section className="deck-surface overflow-hidden" aria-labelledby="service-entry-title">
      <div className="flex items-start gap-3 border-b p-4">
        <div className="min-w-0">
          <h2 id="service-entry-title" className="text-section">{t("serviceEntry.embeddedTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("serviceEntry.embeddedHint", { name: t(`services.${service.name}.name`) })}</p>
        </div>
      </div>
      {error && <EntryMessage title={t("serviceEntry.loadFailed")} description={t("serviceEntry.loadFailedHint")} />}
      <iframe
        ref={frame}
        title={t("serviceEntry.frameTitle", { name: t(`services.${service.name}.name`) })}
        src={url}
        sandbox="allow-forms allow-scripts allow-same-origin"
        referrerPolicy="strict-origin-when-cross-origin"
        onError={() => setError(true)}
        style={{ height, display: error ? "none" : "block" }}
        className="w-full border-0 bg-background"
      />
    </section>
  );
}

function EntryMessage({ title, description }: { title: string; description: string }) {
  return (
    <section className="deck-surface flex items-start gap-3 p-5" role="status">
      <TriangleAlert className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div>
        <h2 className="text-section">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
    </section>
  );
}
