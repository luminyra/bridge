import { StatusPill } from "@luminyra/console/cells";
import { ErrorAlert } from "@luminyra/console/error-alert";
import type { ReactNode } from "react";

// Some services are linked by a deployment administrator. Their setup guide
// remains available even when Deck cannot confirm access to the current app.
export function DeploymentAccess({ title, status, confirmed, description, error, actions, instructionsTitle, steps, enrollment, id }: {
  id?: string; enrollment?: ReactNode; title: string; status: string; confirmed?: boolean; description?: ReactNode; error?: Error | null; actions?: ReactNode; instructionsTitle: string; steps: string[];
}) {
  return <section id={id} className="rounded-xl border bg-card space-y-3 p-4 sm:p-5" aria-label={title}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-section">{title}</h2>
      <StatusPill tone={confirmed ? "ok" : "off"}>{status}</StatusPill>
    </div>
    {description && <p className="text-sm text-muted-foreground">{description}</p>}
    {error && <ErrorAlert error={error} />}
    {actions && <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">{actions}</div>}
    {enrollment}
    <details className="border-t pt-3 text-sm">
      <summary className="cursor-pointer font-medium">{instructionsTitle}</summary>
      <ol className="mt-2 list-decimal space-y-1.5 ps-5 text-muted-foreground">{steps.map((step) => <li key={step}>{step}</li>)}</ol>
    </details>
  </section>;
}
