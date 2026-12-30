import { moreLink } from "@luminyra/console/overview";
import { Button } from "@luminyra/console/ui/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { useApps } from "@/context/apps";
import { useByName } from "@/context/services";
import { useSession } from "@/context/session";
import { call } from "@/lib/call";
import { sessionOf } from "@/lib/sessions";

import { EnrollmentControl } from "./enrollment-control";
import { DeploymentAccess } from "./deployment-access";
import { beaconScope } from "./beacon-status";

export function BeaconAccess({ app }: { app: string }) {
  const { t } = useTranslation();
  const { config } = useSession();
  const { pick } = useApps();
  const service = useByName("beacon");
  const client = useQueryClient();
  const session = sessionOf(config, "beacon");
  const access = useQuery({
    queryKey: ["beacon-access", config.services.beacon?.server, session.claims().sub, session.revision(), app],
    queryFn: () => beaconScope(app, (query) => call(config, "beacon", "/v1/admin/operator", query)),
    enabled: !!app && service?.standing === "open", staleTime: 30_000, retry: false,
  });
  if (!config.services.beacon || !app) return null;
  const open = service?.standing === "open";
  const failed = service?.standing === "failed" ? service.error : open ? access.error : null;
  const scope = open && !failed ? access.data : null;
  const pending = service?.standing === "asking" || (open && access.isPending);
  const refresh = async () => {
    if (open) await access.refetch();
    else await client.invalidateQueries({ queryKey: ["who", "beacon"], exact: true });
  };
  return <DeploymentAccess id="beacon-app-access" enrollment={<EnrollmentControl service="beacon" app={app} />}
    title={t("beaconAccess.title")} confirmed={!!scope} error={failed}
    status={t(scope ? "beaconAccess.confirmed" : pending ? "common.loading" : "apps.unreadState")}
    description={scope ? t("beaconAccess.environment", { env: scope.env }) : !failed && !pending && t(service?.standing === "apart" ? "beaconAccess.signIn" : "beaconAccess.unconfirmed")}
    actions={!pending && <>
      {scope && <Link to={"/beacon" as "/"} onClick={() => pick(app)} className={moreLink}>{t("beaconAccess.open")}</Link>}
      {service?.standing === "apart" ? <Link to={"/beacon" as "/"} className={moreLink}>{t("services.signIn")}</Link>
        : <Button type="button" variant="link" size="sm" disabled={access.isFetching} onClick={() => void refresh()} className={moreLink}>{t("beaconAccess.check")}</Button>}
    </>}
    instructionsTitle={t("beaconAccess.instructions")}
    steps={[t("beaconAccess.config", { app }), t("beaconAccess.roles"), t("beaconAccess.secrets")]}
  />;
}
