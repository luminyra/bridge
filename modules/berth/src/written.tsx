import { hiddenIn, turns } from "@luminyra/console/lib/marks";
import { PlainText } from "@luminyra/console/plain-text";
import { Alert, AlertDescription, AlertTitle } from "@luminyra/console/ui/alert";
import { cn } from "cn";
import { TriangleAlert } from "lucide-react";
import { useMemo } from "react";
import { useText } from "./shared";

// Warnings says what could make a text below read differently.
export function Warnings({ text }: { text: string }) {
  const t = useText();
  const hidden = useMemo(() => hiddenIn(text), [text]);
  return (
    <>
      {hidden > 0 && (
        <Alert role="alert">
          <TriangleAlert />
          <AlertTitle>{t(`以下内容含 ${hidden} 个不可见字符`, hidden === 1 ? "1 character below does not show" : `${hidden} characters below do not show`)}</AlertTitle>
          <AlertDescription>
            {t("每个都已在原位置标出编号，例如 U+200B。表情和某些文字会用到少量这类字符，但它们也可能藏有只有程序能读到的内容。", "Each is named in its place, such as U+200B. Emoji and some scripts need a few; they can also carry a message that only a program reads.")}
          </AlertDescription>
        </Alert>
      )}
      {turns(text) && (
        <Alert role="alert">
          <TriangleAlert />
          <AlertTitle>{t("显示顺序可能与实际不同", "The order on the screen may differ from the text")}</AlertTitle>
          <AlertDescription>
            {t("以下内容有从右到左书写的文字，旁边的数字和标点可能换了位置。", "It holds a script written from right to left. Numbers and punctuation beside it can change places.")}
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}

// Written shows what an agent or a plugin's author wrote to whoever approves
// it, whole and as it is. What could make it read differently is pointed out.
export function Written({ text = "", label, tall }: { text?: string; label: string; tall?: boolean }) {
  return (
    <>
      <Warnings text={text} />
      <div tabIndex={0} className={cn("overflow-auto rounded-lg outline-ring focus-visible:outline-2", tall ? "max-h-[32rem]" : "max-h-64")}>
        <PlainText text={text} label={label} />
      </div>
    </>
  );
}
