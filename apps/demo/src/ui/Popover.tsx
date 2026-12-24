import { Popover as Base } from "@base-ui/react/popover"
import type { ComponentProps, ReactElement, ReactNode } from "react"

export const popup =
  "rounded-xl bg-popup shadow-popup outline-none transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none"

export const Popover = (
  { align = "end", children, label, side = "bottom", trigger }: {
    readonly label: string
    readonly trigger: ReactElement
    readonly children: ReactNode
    readonly align?: ComponentProps<typeof Base.Positioner>["align"]
    readonly side?: ComponentProps<typeof Base.Positioner>["side"]
  }
) => (
  <Base.Root>
    <Base.Trigger render={trigger} />
    <Base.Portal>
      <Base.Positioner className="z-50" sideOffset={6} collisionPadding={12} align={align} side={side}>
        <Base.Popup aria-label={label} className={`${popup} w-60 origin-(--transform-origin) p-3`}>
          {children}
        </Base.Popup>
      </Base.Positioner>
    </Base.Portal>
  </Base.Root>
)
