import type { AwakenButton } from "@awakened-fun/widget"
import { useEffect, useRef } from "react"

import type { View } from "../panels/panels.ts"
import { SitePage } from "../site/SitePage.tsx"
import { usePlayground } from "./Playground.tsx"

const views: ReadonlyArray<{ readonly view: View; readonly label: string }> = [
  { view: "button", label: "Button" },
  { view: "connect", label: "Connect" },
  { view: "choose", label: "Choose" },
  { view: "sealed", label: "Sealed" },
  { view: "asleep", label: "Asleep" },
  { view: "waking", label: "Waking" },
  { view: "naming", label: "Naming" },
  { view: "awake", label: "Awake" }
]

const account = "0x1f0A4c3b2D5E6f708192A3b4C5d6E7f8091a2B3c"

/** A step somebody asked for. Each time is a new object, so asking for the same step plays it again. */
export interface Asked {
  readonly view: View
}

const Awakening = (
  { asked, onView, view }: {
    readonly asked: Asked
    readonly view: AwakenButton.Step
    readonly onView: (view: View) => void
  }
) => {
  const { actions, appearance, choose, nft, nfts } = usePlayground()
  const element = useRef<AwakenButton.AwakenButton>(null)
  // What the element shows already, by itself or because it was asked to.
  const shown = useRef<{ readonly asked: Asked | null; readonly nft: typeof nft | null }>({ asked: null, nft: null })

  useEffect(() => {
    if (shown.current.asked === asked && shown.current.nft === nft) return
    shown.current = { asked, nft }
    void element.current?.preview(view, { nft })
  }, [asked, nft, view])

  return (
    <awakened-button
      ref={element}
      display="inline"
      className="absolute inset-0"
      nfts={nfts}
      account={account}
      appearance={appearance}
      actions={actions}
      onstep={({ detail }) => {
        // It is already on its way to the step that was asked for first.
        if (shown.current.asked === null) return
        if (detail.nft !== null && detail.nft !== shown.current.nft) {
          shown.current = { asked, nft: detail.nft }
          choose(detail.nft)
        }
        onView(detail.step)
      }}
    />
  )
}

export const Preview = (
  { asked, onAsk, onView, view }: {
    readonly asked: Asked
    /** What it shows now. */
    readonly view: View
    readonly onAsk: (view: View) => void
    readonly onView: (view: View) => void
  }
) => {
  const { actions, appearance, nft, nfts } = usePlayground()

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Containment keeps the widget's fixed button inside the preview. */}
      <div className="relative min-h-0 flex-1 overflow-hidden contain-layout">
        <div className="absolute inset-0 overflow-hidden" inert>
          <SitePage />
        </div>
        {view === "button"
          ? <awakened-button nfts={nfts} nft={nft} account={account} appearance={appearance} actions={actions} />
          : <Awakening asked={asked} view={view} onView={onView} />}
      </div>
      <fieldset aria-label="Step" className="flex min-w-0 shrink-0 gap-1 overflow-x-auto border-t border-line p-2">
        {views.map(({ label, view: each }) => (
          <button
            key={each}
            type="button"
            aria-pressed={each === view}
            className="shrink-0 rounded-lg px-3 py-1.5 text-[13px] text-quiet hover:text-white aria-pressed:bg-field aria-pressed:text-white"
            onClick={() => onAsk(each)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className="ml-auto shrink-0 rounded-lg bg-white px-3 py-1.5 text-[13px] font-medium text-black"
          onClick={() => onAsk("waking")}
        >
          Play again
        </button>
      </fieldset>
    </div>
  )
}
