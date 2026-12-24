import { ScrollArea as Base } from "@base-ui/react/scroll-area"
import type { ReactNode } from "react"

import { cn } from "./cn.ts"

/** Scrolls behind a thin bar that shows when it is needed. It fills its parent. */
export const ScrollArea = (
  { children, className }: { readonly children: ReactNode; readonly className?: string | undefined }
) => (
  <Base.Root className={cn("min-h-0 min-w-0 flex-1", className)}>
    <Base.Viewport className="h-full overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-inset">
      <Base.Content style={{ minWidth: 0 }}>{children}</Base.Content>
    </Base.Viewport>
    <Base.Scrollbar className="m-1 flex w-1.5 justify-center opacity-0 transition-opacity duration-150 data-hovering:opacity-100 data-scrolling:opacity-100 data-scrolling:duration-0">
      <Base.Thumb className="w-full rounded-full bg-white/25" />
    </Base.Scrollbar>
  </Base.Root>
)
