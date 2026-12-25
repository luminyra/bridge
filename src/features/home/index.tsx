import { HomeBody } from "@luminyra/console/embed";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { moreLink } from "@luminyra/console/overview";
import { PageHeader } from "@luminyra/console/page-header";
import { Section } from "@luminyra/console/section";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { Failure } from "@/components/failure";
import { ServiceName } from "@/components/service-name";
import { useApps } from "@/context/apps";
import { Embedding } from "@/context/embedding";
import { type Shown, useModule, useRenewals, useServices } from "@/context/services";

// HomePage is a card of every service: a few figures and what waits for
// somebody, of the picked app or of all. Each loads, and fails, on its own.
export function HomePage() {
  const { t } = useTranslation();
  const { current } = useApps();
  const services = useServices();
  return (
    <>
      <PageHeader title={t("nav.pages.home")} description={current ? t("home.ofApp", { name: current.name }) : t("home.ofAll")} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        {services.map((s) => <Card key={s.name} service={s} />)}
      </div>
    </>
  );
}

function Card({ service }: { service: Shown }) {
  const { t } = useTranslation();
  const label = t(`services.${service.name}.name`);
  return (
    <Section
      flush
      title={<ServiceName service={service} />}
      action={<Link to={`/${service.name}` as "/"} aria-label={t("home.open", { name: label })} className={moreLink}>{t("embed.open")}</Link>}
      className="[&>:first-child]:flex-row [&>:first-child]:items-center [&>:first-child]:justify-between [&>:last-child]:gap-0"
    >
      <Failure className="m-4 w-auto sm:m-5">
        {service.standing === "apart" ? <p className="px-4 py-4 text-sm text-pretty text-muted-foreground sm:px-5">{t("home.apart")}</p> : service.standing === "failed" ? <ErrorAlert error={service.error} className="m-4 w-auto sm:m-5" /> : service.standing === "asking" ? <Waiting /> : <Body service={service} />}
      </Failure>
    </Section>
  );
}

function Body({ service }: { service: Shown }) {
  const module = useModule(service);
  const renewals = useRenewals(service.name);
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
