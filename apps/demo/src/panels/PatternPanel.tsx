import type { Pattern } from "@awakened-fun/widget"
import { useState } from "react"

import { PackGrid } from "../controls/PackGrid.tsx"
import { usePlayground } from "../playground/Playground.tsx"
import { layersOf } from "../playground/useSettings.ts"
import { labelOf, patternOf, patterns } from "./choices.ts"
import { CustomDrawing, drawingOf, firstDrawing } from "./CustomDrawing.tsx"
import { PatternOptions } from "./PatternOptions.tsx"

const nameOf = (layer: Pattern.Pattern): string =>
  layer.type === "image"
    ? "Picture"
    : layer.type === "custom"
    ? "Your drawing"
    : typeof layer.type === "string"
    ? labelOf(layer.type)
    : "Any of some"

const tab =
  "h-8 rounded-lg bg-field px-3 text-[13px] text-zinc-300 hover:text-white aria-pressed:bg-white aria-pressed:text-black"

export const PatternPanel = () => {
  const { appearance, change, nft } = usePlayground()
  const [active, setActive] = useState(0)
  const layers = layersOf(appearance)
  const at = Math.min(active, layers.length - 1)
  const layer = layers[at]

  const write = (next: ReadonlyArray<Pattern.Pattern>) =>
    change({ pattern: next.length === 0 ? null : next.length === 1 ? next[0] : next })
  const set = (next: Pattern.Pattern) =>
    write(layers.length === 0 ? [next] : layers.map((before, i) => i === at ? next : before))

  return (
    <>
      <div className="grid gap-1.5">
        <div className="text-[13px] font-medium text-zinc-200">Layers</div>
        <div className="flex flex-wrap gap-1.5">
          {layers.map((each, i) => (
            <button
              key={i}
              type="button"
              className={tab}
              aria-pressed={i === at}
              onClick={() => setActive(i)}
            >
              {nameOf(each)}
            </button>
          ))}
          {layers.length < 3
            ? (
              <button
                type="button"
                className={tab}
                onClick={() => {
                  write([...layers, { type: "stars", colors: "accents" }])
                  setActive(layers.length)
                }}
              >
                Add
              </button>
            )
            : null}
          {layer === undefined ?
            null :
            (
              <button type="button" className={tab} onClick={() => write(layers.filter((_, i) => i !== at))}>
                Remove
              </button>
            )}
        </div>
        <p className="text-xs leading-snug text-quiet">
          Up to three here, on top of each other. Without any, the pack is one colour.
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          className={tab}
          aria-pressed={layer?.type === "any"}
          onClick={() => set({ type: "any" })}
        >
          A different one for each NFT
        </button>
        <button
          type="button"
          className={tab}
          aria-pressed={layer?.type === "image"}
          onClick={() => set({ type: "image", url: nft.image.url ?? "" })}
        >
          A picture
        </button>
        <button
          type="button"
          className={tab}
          aria-pressed={layer?.type === "custom"}
          onClick={() => set({ type: "custom", draw: drawingOf(firstDrawing) })}
        >
          Draw your own
        </button>
      </div>
      {layer?.type === "custom" ? <CustomDrawing onDraw={(draw) => set({ ...layer, draw })} /> : null}
      {layer === undefined ? null : <PatternOptions layer={layer} onChange={set} />}
      {patterns.map(({ choices, family }) => (
        <section key={family} className="grid gap-1.5">
          <h3 className="text-[13px] font-medium text-zinc-200">{family}</h3>
          <PackGrid
            choices={choices}
            nft={nft}
            value={typeof layer?.type === "string" ? layer.type : null}
            onChoose={({ key }) => {
              const next = patternOf(key as Pattern.Name)
              // The other settings of the layer are kept, so patterns can be compared.
              const { angle, density, scale, seed, strength, vary } = layer ?? {}
              set({ angle, density, scale, seed, strength, vary, ...next })
            }}
          />
        </section>
      ))}
    </>
  )
}
