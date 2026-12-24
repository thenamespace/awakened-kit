import type { ReactNode } from "react"

/** Settings that belong together, under a name. */
export const Group = ({ children, title }: { readonly title: string; readonly children: ReactNode }) => (
  <section className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t border-line pt-5 first:border-0 first:pt-0">
    <h3 className="text-xs font-medium text-quiet">{title}</h3>
    {children}
  </section>
)
