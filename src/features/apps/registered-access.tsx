import { moreLink } from "@luminyra/console/overview";
import { Button } from "@luminyra/console/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useApps } from "@/context/apps";
import { useByName } from "@/context/services";
import { useSession } from "@/context/session";
import { EnrollmentControl } from "./enrollment-control";
import { DeploymentAccess } from "./deployment-access";

type Service = "parley" | "berth";

// Parley lists the intersection of registered tenants and operator delegation.
// Berth confirms only the audience of the current, authenticated console user.
function confirmedBy(service: Service, who: unknown, app: string): boolean {
  if (!who || typeof who !== "object") return false;
  if (service === "parley") return "apps" in who && Array.isArray(who.apps) && who.apps.includes(app);
  return "appId" in who && who.appId === app;
}

function RegisteredAccess({ service, app }: { service: Service; app: string }) {
  const { t } = useTranslation();
  const { config } = useSession();
  const { pick } = useApps();
  const shown = useByName(service);
  const client = useQueryClient();
  if (!config.services[service] || !app) return null;
  const queryKey = ["who", service];
  const probe = client.getQueryData<{ who?: unknown } | null>(queryKey);
  const confirmed = shown?.standing === "open" && confirmedBy(service, probe?.who, app);
  const pending = shown?.standing === "asking";
  const apart = shown?.standing === "apart";
  const prefix = service === "parley" ? "parleyAccess" : "berthAccess";
  const to = service === "parley" ? "/parley" : "/berth";
  return <DeploymentAccess id={service + "-app-access"} enrollment={<EnrollmentControl service={service} app={app} />}
    title={t(service === "parley" ? "services.parley.name" : "berthAccess.title")} confirmed={confirmed} error={shown?.error}
    status={t(confirmed ? "deploymentApps.confirmed" : pending ? "common.loading" : "apps.unreadState")}
    description={confirmed ? t(`${prefix}.available`) : !pending && !shown?.error && t(apart ? "deploymentApps.signIn" : `${prefix}.unknown`)}
    actions={!pending && <>
      {confirmed && <Link to={to as "/"} className={moreLink} onClick={() => pick(app)}>{t(`${prefix}.open`)}</Link>}
      {apart ? <Link to={to as "/"} className={moreLink}>{t("services.signIn")}</Link> :
        <Button type="button" variant="link" size="sm" className={moreLink} onClick={() => void client.invalidateQueries({ queryKey, exact: true })}>{t("deploymentApps.check")}</Button>}
    </>}
    instructionsTitle={t("deploymentApps.instructions")}
    steps={[t(`${prefix}.register`, { app }), t(`${prefix}.authorize`, { app }), t(`${prefix}.verify`)]}
  />;
}

export const ParleyAccess = ({ app }: { app: string }) => <RegisteredAccess service="parley" app={app} />;
export const BerthAccess = ({ app }: { app: string }) => <RegisteredAccess service="berth" app={app} />;
