import { CopyCheck, RotateCcw, Undo2 } from "lucide-react"

import { Hint } from "../controls/Field.tsx"
import { pictureOf, titleOf } from "../nfts/words.ts"
import { usePlayground } from "../playground/Playground.tsx"
import { Button } from "../ui/Button.tsx"
import { ScrollArea } from "../ui/ScrollArea.tsx"
import { Segmented } from "../ui/Segmented.tsx"
import { Tooltip } from "../ui/Tooltip.tsx"
import { type Panel, panels } from "./panels.ts"

/** Whose look is being changed, and what else can be done with it. */
const Scope = () => {
  const { forgetOwn, hasOwn, looks, nft, scope, setScope, useForAll } = usePlayground()
  const others = Object.keys(looks.own).length

  return (
    <div className="grid shrink-0 gap-2.5 border-b border-line p-3">
      <div className="flex items-center gap-2.5">
        <img
          src={pictureOf(nft)}
          alt=""
          className="size-9 rounded-lg bg-field object-cover outline-1 -outline-offset-1 outline-white/10"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium">{titleOf(nft)}</div>
          <div className="flex items-center gap-1.5 truncate text-xs text-quiet">
            {hasOwn(nft) ? <span className="size-1.5 rounded-full bg-own" /> : null}
            {hasOwn(nft) ? "Has a look of its own" : "Has everyone's look"}
          </div>
        </div>
        {hasOwn(nft)
          ? (
            <>
              <Tooltip text="Give every NFT this look">
                <Button look="ghost" size="icon" aria-label="Give every NFT this look" onClick={useForAll}>
                  <CopyCheck />
                </Button>
              </Tooltip>
              <Tooltip text="Back to everyone's look">
                <Button look="ghost" size="icon" aria-label="Back to everyone's look" onClick={forgetOwn}>
                  <Undo2 />
                </Button>
              </Tooltip>
            </>
          )
          : null}
      </div>
      <Segmented
        label="What to change"
        of={["one", "all"] as const}
        value={scope}
        labelOf={(value) => value === "one" ? "This NFT" : "Every NFT"}
        onChange={setScope}
      />
      {scope === "all" && others > 0
        ? (
          <Hint>
            {others === 1
              ? "1 NFT has a look of its own and keeps it."
              : `${others} NFTs have their own look and keep it.`}
          </Hint>
        )
        : null}
    </div>
  )
}

export const Inspector = (
  { onOpen, panel: asked }: { readonly panel: Panel; readonly onOpen: (panel: Panel) => void }
) => {
  const { change, look } = usePlayground()
  const { style: worn = "card" } = look
  const shown = panels.filter(({ styles }) => styles?.includes(worn) ?? true)
  // Another NFT can be in another style, which has other settings.
  const panel = shown.find((each) => each === asked) ?? shown[0] ?? asked
  const { Fields, name, of, part } = panel

  return (
    <section
      aria-label="Settings"
      className="flex min-h-0 shrink-0 border-line bg-panel stacked:h-[42%] stacked:flex-col stacked:border-t beside:w-[min(468px,52%)] beside:border-l"
    >
      <nav
        aria-label="Settings"
        className="flex shrink-0 gap-0.5 overflow-auto border-line p-2 [scrollbar-width:none] stacked:border-b beside:w-29 beside:flex-col beside:border-r"
      >
        {shown.map((each) => (
          <button
            key={each.name}
            type="button"
            aria-current={each === panel ? "true" : undefined}
            className="flex h-9 shrink-0 items-center gap-2 rounded-lg px-2.5 text-[13px] text-quiet transition-colors duration-150 hover:text-white aria-[current=true]:bg-field aria-[current=true]:font-medium aria-[current=true]:text-white"
            onClick={() => onOpen(each)}
          >
            <each.Icon className="size-4 shrink-0" strokeWidth={1.75} />
            {each.name}
          </button>
        ))}
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {of === "look" ? <Scope /> : null}
        <ScrollArea key={name}>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4">
            <div className="flex h-7 items-center justify-between">
              <h2 className="text-base font-semibold tracking-tight">{name}</h2>
              {part === null || look[part] === undefined
                ? null
                : (
                  <Button look="ghost" size="small" onClick={() => change({ [part]: undefined })}>
                    <RotateCcw />
                    Reset
                  </Button>
                )}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
              {of === "site" ? <Hint>The same for every NFT.</Hint> : null}
              <Fields />
            </div>
          </div>
        </ScrollArea>
      </div>
    </section>
  )
}
