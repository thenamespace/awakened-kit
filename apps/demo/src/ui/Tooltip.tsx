import { Tooltip as Base } from "@base-ui/react/tooltip"
import type { ComponentProps, ReactElement } from "react"

/** Names something that shows no words. The trigger needs an `aria-label` too, because nobody hears a tooltip. */
export const Tooltip = (
  { children, side = "top", text }: {
    readonly text: string
    readonly children: ReactElement
    readonly side?: ComponentProps<typeof Base.Positioner>["side"]
  }
) => (
  <Base.Root>
    <Base.Trigger render={children} />
    <Base.Portal>
      <Base.Positioner className="z-50" sideOffset={6} side={side}>
        <Base.Popup className="origin-(--transform-origin) rounded-lg bg-white px-2 py-1 text-xs font-medium text-zinc-950 transition-[opacity,scale] duration-100 data-ending-style:opacity-0 data-instant:duration-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none">
          {text}
        </Base.Popup>
      </Base.Positioner>
    </Base.Portal>
  </Base.Root>
)
