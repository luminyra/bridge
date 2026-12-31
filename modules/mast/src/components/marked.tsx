import { pieces } from "@luminyra/console/lib/marks";
import { useTranslation } from "react-i18next";

// Marked writes a line of a document, with every character that a reader would
// not see named in its place.
export function Marked({ text }: { text: string }) {
  const { t } = useTranslation();
  return pieces(text).map((p, i) =>
    p.code ? (
      <mark key={i} data-hidden title={t("text.hiddenCharacter")} className="mx-px rounded border border-warning/40 bg-waiting-wash px-1 text-[0.85em] font-medium text-warning">
        {p.code}
      </mark>
    ) : (
      p.text
    ),
  );
}
