import { PageHeader } from "@luminyra/console/page-header";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";

import { ServiceDirectory } from "./service-directory";

const route = getRouteApi("/services");

export function Directory() {
  const { t } = useTranslation();
  const q: string = route.useSearch({ select: (search) => search.q ?? "" });
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const search = (value: string) => void navigate({ to: "/services", search: { q: value || undefined }, replace: true, resetScroll: false });
  return (
    <>
      <PageHeader title={t("nav.directory")} description={t("directory.intro")} />
      <div role="search" className="mb-6 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:max-w-sm">
          <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input ref={input} type="search" className="ps-9" aria-label={t("nav.search")} placeholder={t("directory.placeholder")} value={q} maxLength={256} onChange={(e) => search(e.target.value)} />
        </div>
        {q && <Button variant="quiet" size="sm" onClick={() => { search(""); input.current?.focus(); }}>{t("filters.clear")}</Button>}
      </div>
      <ServiceDirectory query={q} />
    </>
  );
}
