import { SuggestionInput } from "@luminyra/console/suggestion-input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@luminyra/console/ui/input-group";
import { Banknote, Coins, Currency } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "cn";
import { useTranslation } from "react-i18next";

import { figure } from "@/lib/money";

// Keep the code next to the mark: several currencies share a symbol.
const symbols: Record<string, string> = {
  USD: "$", CAD: "$", AUD: "$", SGD: "$", HKD: "$", CNY: "¥", JPY: "¥",
  EUR: "€", GBP: "£", KRW: "₩", INR: "₹", UGX: "USh",
};

export function currencyIcon(code: string) {
  const unit = code.trim().toUpperCase();
  const symbol = symbols[unit];
  if (!symbol) {
    const Icon = unit === "PTS" ? Coins : Currency;
    return <Icon aria-hidden="true" className="size-4 shrink-0" />;
  }
  return <span aria-hidden="true" data-symbol={symbol} className={cn("before:content-[attr(data-symbol)] inline-grid size-4 shrink-0 place-items-center self-center rounded-full bg-brand-ink/10 font-sans font-semibold leading-none text-brand-ink", symbol.length > 1 ? "text-[8px]" : "text-xs")} />;
}

export function currencyOption(value: string) {
  return { value, label: value, icon: currencyIcon(value) };
}

export function currencyLabel(code: string) {
  return <span className="inline-flex items-center gap-1.5 align-middle">{currencyIcon(code)}{code}</span>;
}

export function CurrencyInput(props: ComponentProps<typeof SuggestionInput>) {
  return <SuggestionInput {...props} openOnInputClick icon={currencyIcon} autoComplete="off" spellCheck={false} maxLength={3} className="uppercase" />;
}

export function AmountInput({ currency, ...props }: ComponentProps<typeof InputGroupInput> & { currency?: string }) {
  return (
    <InputGroup>
      <InputGroupAddon><Banknote aria-hidden="true" /></InputGroupAddon>
      <InputGroupInput inputMode="decimal" autoComplete="off" className="tabular-nums" {...props} />
      {currency && <InputGroupAddon align="inline-end">{currencyLabel(currency)}</InputGroupAddon>}
    </InputGroup>
  );
}

// Money is an amount with its currency's code, quieter, after it.
export function Money({ amount, currency, signed, className }: { amount: number; currency: string; signed?: boolean; className?: string }) {
  const { i18n } = useTranslation();
  return (
    <span className={cn("whitespace-nowrap tabular-nums", className)}>
      {signed && amount > 0 ? "+" : ""}
      {figure(amount, currency, i18n.resolvedLanguage)} <span className="text-xs font-normal text-muted-foreground">{currency}</span>
    </span>
  );
}
