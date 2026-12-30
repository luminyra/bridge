import * as React from "react"
import { ChevronDownIcon } from "lucide-react"
import { cn } from "cn"

export interface DisclosureProps extends Omit<React.ComponentProps<"div">, "children"> {
  /** The visible, keyboard-accessible label for the disclosure. */
  summary: React.ReactNode
  children: React.ReactNode
  /** Pass this prop to control the open state from the parent. */
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  disabled?: boolean
}

/** A small accessible disclosure with controlled and uncontrolled state modes. */
function Disclosure({
  summary,
  children,
  open,
  defaultOpen = false,
  onOpenChange,
  disabled = false,
  className,
  id,
  ...props
}: DisclosureProps) {
  const generatedId = React.useId()
  const contentId = id ? `${id}-content` : `disclosure-${generatedId}-content`
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen)
  const isOpen = open ?? uncontrolledOpen

  const toggle = () => {
    if (disabled) return
    const next = !isOpen
    if (open === undefined) setUncontrolledOpen(next)
    onOpenChange?.(next)
  }

  return (
    <div
      data-slot="disclosure"
      data-state={isOpen ? "open" : "closed"}
      className={cn("rounded-lg", className)}
      id={id}
      {...props}
    >
      <button
        type="button"
        data-slot="disclosure-trigger"
        aria-controls={contentId}
        aria-expanded={isOpen}
        disabled={disabled}
        className="group flex w-full items-center justify-between gap-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
        onClick={toggle}
      >
        <span className="min-w-0 flex-1">{summary}</span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform group-aria-expanded:rotate-180"
        />
      </button>
      <div
        id={contentId}
        data-slot="disclosure-content"
        hidden={!isOpen}
        className="pt-3"
      >
        {children}
      </div>
    </div>
  )
}

export { Disclosure }
