import { ErrorAlert } from "@luminyra/console/error-alert";
import { Button } from "@luminyra/console/ui/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useByName } from "@/context/services";
import { useSession } from "@/context/session";
import { call } from "@/lib/call";
import { findWeirLink, isWeirAdmin, type WeirLink } from "@luminyra/console/lib/weir-link";

export function WeirAccess({ app }: { app: string }) {
  const { t } = useTranslation();
  const { config } = useSession();
  const service = useByName("weir");
  const client = useQueryClient();
  const me = client.getQueryData<{ who?: { member?: { role?: string }; key?: { admin?: boolean } } }>(["who", "weir"])?.who;
  const admin = service?.standing === "open" && isWeirAdmin(me);
  const lookup = useQuery({ queryKey: ["weir-link", config.issuer, app], enabled: admin, retry: false, staleTime: 0,
    queryFn: () => findWeirLink(config.issuer, app, query => call<{ apps: WeirLink[]; next?: string }>(config, "weir", "/weir/v1/admin/apps", query)),
  });
  if (!service) return null;
  const linked = lookup.data;
  return <section id="weir-app-access" className="deck-surface space-y-3 p-4 sm:p-5" aria-label={t("weirLink.title")}>
    <h2 className="text-section">{t("weirLink.title")}</h2>
    <p className="text-sm text-muted-foreground">{t("weirLink.hint")}</p>
    {service.standing === "failed" || lookup.error ? <><ErrorAlert error={service.error ?? lookup.error} /><Button variant="outline" size="sm" onClick={() => void (admin ? lookup.refetch() : client.invalidateQueries({queryKey:["who", "weir"], exact:true}))}>{t("apps.again")}</Button></> :
      service.standing === "apart" ? <Link className="text-link" to={"/weir" as "/"}>{t("services.signIn")}</Link> :
      service.standing === "asking" || (admin && lookup.isPending) ? <p role="status">{t("common.loading")}</p> :
      !admin ? <p className="text-sm">{t("weirLink.admin")}</p> :
      linked ? <div className="flex flex-wrap items-center gap-3"><span>{t(linked.disabled ? "weirLink.disabled" : "weirLink.linked", {name:linked.name})}</span><Link className="text-link" to={("/weir/applications/" + encodeURIComponent(linked.id)) as "/"}>{t("weirLink.manage")}</Link></div> :
      <Button size="sm" variant="outline" nativeButton={false} render={<Link to={"/weir/applications" as "/"} search={{linkApp:app} as never} />}>{t("weirLink.create")}</Button>}
  </section>;
}
