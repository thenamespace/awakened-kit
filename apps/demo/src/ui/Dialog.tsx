import { Dialog as Base } from "@base-ui/react/dialog"
import { X } from "lucide-react"
import type { ReactElement, ReactNode } from "react"

import { Button } from "./Button.tsx"
import { popup } from "./Popover.tsx"

export const Dialog = (
  { children, isOpen, onOpenChange, title, trigger }: {
    readonly title: string
    readonly trigger: ReactElement
    readonly children: ReactNode
    readonly isOpen?: boolean | undefined
    readonly onOpenChange?: ((isOpen: boolean) => void) | undefined
  }
) => (
  <Base.Root
    {...isOpen === undefined ? {} : { open: isOpen }}
    {...onOpenChange === undefined ? {} : { onOpenChange: (next: boolean) => onOpenChange(next) }}
  >
    <Base.Trigger render={trigger} />
    <Base.Portal>
      <Base.Backdrop className="fixed inset-0 z-40 bg-black/60 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <Base.Viewport className="fixed inset-0 z-50 grid place-items-center p-4">
        <Base.Popup
          className={`${popup} flex max-h-[min(720px,calc(100dvh-2rem))] w-full max-w-xl flex-col rounded-2xl`}
        >
          <header className="flex shrink-0 items-center justify-between py-3 pr-3 pl-5">
            <Base.Title className="text-[15px] font-semibold">{title}</Base.Title>
            <Base.Close render={<Button look="ghost" size="icon" aria-label="Close" />}>
              <X />
            </Base.Close>
          </header>
          <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto overscroll-contain px-5 pb-5">
            {children}
          </div>
        </Base.Popup>
      </Base.Viewport>
    </Base.Portal>
  </Base.Root>
)
