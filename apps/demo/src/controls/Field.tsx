import { Field as Base } from "@base-ui/react/field"
import type { ReactNode } from "react"

export const labelClass = "text-[13px] font-medium text-zinc-200"

/** What a setting does, when its name does not say it. */
export const Hint = ({ children }: { readonly children: ReactNode }) => (
  <p className="text-xs leading-snug text-pretty text-quiet">{children}</p>
)

/** A setting with an input: its name, the input and a hint, which belong together for a screen reader. */
export const Field = (
  { children, hint, label }: {
    readonly label: string
    readonly hint?: string | undefined
    readonly children: ReactNode
  }
) => (
  <Base.Root className="grid gap-1.5">
    <Base.Label className={labelClass}>{label}</Base.Label>
    {children}
    {hint === undefined ?
      null :
      <Base.Description className="text-xs leading-snug text-pretty text-quiet">{hint}</Base.Description>}
  </Base.Root>
)
