import { Star } from "lucide-react";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@luminyra/console/ui/button";

import { Shortcuts } from "@/hooks/use-shortcuts";
import type { Name } from "@/places";

export function Favorite({ name }: { name: Name }) {
  const { t } = useTranslation();
  const { favorites, toggle } = useContext(Shortcuts);
  const saved = favorites.includes(name);
  const label = t(saved ? "home.unpin" : "home.pin", { name: t(`services.${name}.name`) });
  return (
    <Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} aria-pressed={saved} onClick={() => toggle(name)}
      className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:text-brand-ink">
      <Star className="size-4" fill={saved ? "currentColor" : "none"} aria-hidden />
    </Button>
  );
}
