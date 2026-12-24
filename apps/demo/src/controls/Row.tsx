import type { ReactNode } from "react"

/** A setting: its name, what it does when that is not plain, and the control. */
export const Row = (
  { children, hint, label }: {
    readonly label: string
    readonly hint?: string | undefined
    readonly children: ReactNode
  }
) => (
  <div className="grid gap-1.5">
    <div className="text-[13px] font-medium text-zinc-200">{label}</div>
    {children}
    {hint === undefined ? null : <p className="text-xs leading-snug text-quiet">{hint}</p>}
  </div>
)
