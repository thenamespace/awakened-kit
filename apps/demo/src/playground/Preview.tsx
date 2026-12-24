import type { AwakenButton } from "@awakened-fun/widget"
import { Play } from "lucide-react"
import { useEffect, useRef } from "react"

import { NftDock } from "../nfts/NftDock.tsx"
import type { View } from "../panels/panels.ts"
import { SitePage } from "../site/SitePage.tsx"
import { Button } from "../ui/Button.tsx"
import { Segmented } from "../ui/Segmented.tsx"
import { usePlayground } from "./Playground.tsx"

const labels = {
  button: "Button",
  connect: "Connect",
  choose: "Choose",
  sealed: "Sealed",
  asleep: "Asleep",
  waking: "Waking",
  naming: "Naming",
  awake: "Awake"
} satisfies Record<View, string>

const views = Object.keys(labels) as ReadonlyArray<View>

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
  const { actions, appearance, choose, nft, owned } = usePlayground()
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
      className="absolute inset-0 min-h-0"
      nfts={owned}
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
  const { actions, appearance, holding, nft, owned } = usePlayground()
  // With one NFT there is nothing to choose, so a visitor never sees that step.
  const steps = holding === "1" ? views.filter((each) => each !== "choose") : views

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-13 shrink-0 items-center gap-2 border-b border-line px-3">
        <div className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
          <Segmented
            label="Step"
            isCompact
            className="bg-transparent p-0"
            of={steps}
            value={view}
            labelOf={(each) => labels[each]}
            onChange={onAsk}
          />
        </div>
        <Button onClick={() => onAsk("waking")}>
          <Play className="fill-current" />
          Play
        </Button>
      </div>
      {/* Containment keeps the widget's fixed button inside the preview. */}
      <div className="relative min-h-0 flex-1 overflow-hidden contain-layout">
        <div className="absolute inset-0 overflow-hidden" inert>
          <SitePage />
        </div>
        {view === "button"
          ? (
            <awakened-button
              nfts={owned}
              nft={holding === "1" ? nft : null}
              account={account}
              appearance={appearance}
              actions={actions}
            />
          )
          : <Awakening asked={asked} view={view} onView={onView} />}
      </div>
      <NftDock
        onHold={(next) => {
          if (next === "1" && view === "choose") onAsk("sealed")
        }}
      />
    </div>
  )
}
