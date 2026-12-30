import { DocumentTitle } from "@luminyra/console/console";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { NotFound } from "@luminyra/console/not-found";
import { PageHeader } from "@luminyra/console/page-header";
import { Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { Spinner } from "@luminyra/console/ui/spinner";
import { useMutation } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { LogIn } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { Failure } from "@/components/failure";
import { ServiceEntry } from "@/components/service-entry";
import { Embedding } from "@/context/embedding";
import { type Shown, useByName, useModule, useRenewals } from "@/context/services";
import { useSession } from "@/context/session";
import { providerOf, sessionOf } from "@/lib/sessions";
import { names } from "@/places";

// ServicePage is the console of the service that the address names. It draws
// its own pages, under the address, and keeps its place in between.
export function ServicePage() {
  const { config } = useSession();
  const { t } = useTranslation();
  const { service: name } = useParams({ strict: false });
  const service = useByName(name ?? "");
  if (!service) {
    const denied = names.find((key) => key === name && config.services[key]);
    if (!denied) return <NotFound />;
    return (
      <>
        <PageHeader title={t("noAccess.title")} description={t("services.denied", { name: t(`services.${denied}.name`) })} />
        <Link to="/" className="text-sm underline">{t("services.deniedLink")}</Link>
      </>
    );
  }
  return service.standing === "apart" ? <Apart key={service.name} service={service} /> : <Console key={service.name} service={service} />;
}

function Console({ service }: { service: Shown }) {
  if (service.manifest.entry.mode !== "native") {
    return <Named service={service}><ServiceEntry service={service} /></Named>;
  }
  return <NativeConsole service={service} />;
}

function NativeConsole({ service }: { service: Shown }) {
  const module = useModule(service);
  const renewals = useRenewals(service.name);
  if (!module.data) return <Named service={service}>{module.error ? <ErrorAlert error={module.error} /> : <Loading />}</Named>;
  const { View } = module.data;
  return (
    <Failure>
      <Embedding name={service.name}>
        <View key={renewals} />
      </Embedding>
    </Failure>
  );
}

// Apart signs the operator in to a service that has an app of its own in ward.
// Ward has signed them in already, so this is a round trip that asks nothing;
// after one that failed, they start it themselves.
function Apart({ service }: { service: Shown }) {
  const { t } = useTranslation();
  const { config, refused } = useSession();
  const failed = refused?.name === service.name ? refused.error : null;
  const login = useMutation({ mutationKey: ["me", service.name], gcTime: 0, meta: { inline: true }, mutationFn: () => sessionOf(config, service.name).signIn(providerOf(config, service.name)) });
  const gone = useRef(false);
  const { mutate: go } = login;
  useEffect(() => {
    if (failed || gone.current) return;
    gone.current = true;
    go();
  }, [failed, go]);
  const error = login.error ?? failed;
  if (!error) return <Named service={service}><Loading /></Named>;
  return (
    <Named service={service}>
      <Section title={t("services.apart", { name: service.name })} description={t("services.apartHint")}>
        <ErrorAlert error={error} />
        <Button className="self-start" disabled={login.isPending || login.isSuccess} onClick={() => go()}>
          {login.isPending ? <Spinner data-icon="inline-start" /> : <LogIn data-icon="inline-start" />}
          {t("services.signIn")}
        </Button>
      </Section>
    </Named>
  );
}

// Named titles the page while the service's console cannot.
function Named({ service, children }: { service: Shown; children: ReactNode }) {
  const { t } = useTranslation();
  const name = t(`services.${service.name}.name`);
  return (
    <>
      <h1 className="sr-only">{name}</h1>
      <DocumentTitle>{name}</DocumentTitle>
      {children}
    </>
  );
}

function Loading() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("common.loading")} className="flex flex-col gap-5">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-36 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
