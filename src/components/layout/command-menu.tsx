import { CommandPalette, HostGroups } from "@luminyra/console/command-palette";
import type { CommandMenuProps } from "@luminyra/console/shell";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useSession } from "@/context/session";
import { useRows } from "@/hooks/use-rows";

// CommandMenu is the search on bridge's own pages. A service's console has its
// own, with the same rows under what it finds itself.
export default function CommandMenu({ open, onOpenChange }: CommandMenuProps) {
  const { t } = useTranslation();
  const { signOut } = useSession();
  const rows = useRows();
  const [query, setQuery] = useState("");
  return (
    <CommandPalette open={open} onOpenChange={onOpenChange} query={query} onQueryChange={setQuery} placeholder={t("finder.what")} onSignOut={signOut}>
      <HostGroups groups={rows(query.trim())} />
    </CommandPalette>
  );
}
