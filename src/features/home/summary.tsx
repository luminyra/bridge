import { type Attention, HomeBody, Report } from "@luminyra/console/embed";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { moreLink, TodoPresentation } from "@luminyra/console/overview";
import { Section } from "@luminyra/console/section";
import { Link } from "@tanstack/react-router";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { showServiceCode } from "@/lib/text";
import { Failure } from "@/components/failure";
import { Favorite } from "@/components/favorite";
import { ServiceName } from "@/components/service-name";
import { Embedding } from "@/context/embedding";
import { type Shown, useModule, useRenewals } from "@/context/services";
import { queueRow, type QueueTargets } from "./queue";
import type { Name } from "@/places";

// Visible cards load first. Stagger the other summaries so the workspace can
// report pending work even if the operator never scrolls to the last card.
export function Summary({
  service,
  priority,
  delay,
  visible,
  report,
  queue,
  scope,
  appNames,
}: {
  queue?: QueueTargets;
  scope: string;
  appNames: ReadonlyMap<string, string>;
  service: Shown;
  priority: boolean;
  delay: number;
  visible: boolean;
  report: (name: Name, status: Attention) => void;
}) {
  const { t, i18n } = useTranslation();
  const showCode = showServiceCode(i18n);
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(priority);
  const update = useCallback((status: Attention) => report(service.name, status), [service.name, report]);
  useEffect(() => {
    if (ready) return;
    if (priority) {
      setReady(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setReady(true);
      },
      { rootMargin: "100px" },
    );
    observer.observe(ref.current!);
    const timer = setTimeout(() => setReady(true), delay);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [ready, priority, delay]);
  return (
    <div hidden={!visible} ref={ref} data-summary={service.name} className="min-w-0">
      <Report value={update}>
        <TodoPresentation
          value={
            queue
              ? (item) =>
                  visible &&
                  queueRow(
                    item,
                    queue,
                    t(`services.${service.name}.name`),
                    service.name,
                    appNames.get(item.appName ?? "") || item.appName || scope,
                    t("home.alertItem"),
                    t("home.pendingItem"),
                    showCode,
                  )
              : null
          }
        >
          <Card service={service} ready={ready} />
        </TodoPresentation>
      </Report>
    </div>
  );
}

function Card({ service, ready }: { service: Shown; ready: boolean }) {
  const { t } = useTranslation();
  const label = t(`services.${service.name}.name`);
  const report = useContext(Report);
  return (
    <Section
      flush
      title={<ServiceName service={service} />}
      action={
        <>
          <Favorite name={service.name} />
          <Link to={`/${service.name}` as "/"} aria-label={t("home.open", { name: label })} className={moreLink}>
            {t("embed.open")}
          </Link>
        </>
      }
      className="h-full [&>:first-child]:flex-row [&>:first-child]:items-center [&>:first-child]:justify-between [&>:last-child]:gap-0"
    >
      <Failure className="m-4 w-auto sm:m-5" onFailure={() => report?.("alert")}>
        {service.standing === "apart" ? (
          <p className="px-4 py-4 text-sm text-pretty text-muted-foreground sm:px-5">{t("home.apart")}</p>
        ) : service.standing === "failed" ? (
          <ErrorAlert error={service.error} className="m-4 w-auto sm:m-5" />
        ) : service.standing === "asking" || !ready ? (
          <Waiting />
        ) : (
          <Body service={service} />
        )}
      </Failure>
    </Section>
  );
}

function Body({ service }: { service: Shown }) {
  const module = useModule(service);
  const renewals = useRenewals(service.name);
  const report = useContext(Report);
  useEffect(() => {
    if (module.error) report?.("alert");
  }, [module.error, report]);
  if (module.error) return <ErrorAlert error={module.error} className="m-4 w-auto sm:m-5" />;
  if (!module.data) return <Waiting />;
  const { Home } = module.data;
  return (
    <Embedding name={service.name}>
      <Home key={renewals} />
    </Embedding>
  );
}

const Waiting = () => <HomeBody loading figures={[]} count={0} done="" />;
