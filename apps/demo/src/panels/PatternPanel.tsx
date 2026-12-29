import type { Pattern } from "@awakened-fun/widget"
import { Image, PencilRuler, Plus, Shuffle, Trash2 } from "lucide-react"
import { useState } from "react"

import { Hint } from "../controls/Field.tsx"
import { Group } from "../controls/Group.tsx"
import { PackGrid } from "../controls/PackGrid.tsx"
import { usePlayground } from "../playground/Playground.tsx"
import { Button } from "../ui/Button.tsx"
import { Segmented } from "../ui/Segmented.tsx"
import { Tooltip } from "../ui/Tooltip.tsx"
import { labelOf, patternOf, patterns } from "./choices.ts"
import { CustomDrawing, drawingOf, firstDrawing } from "./CustomDrawing.tsx"
import { PatternOptions } from "./PatternOptions.tsx"

const most = 3

const nameOf = (layer: Pattern.Pattern | undefined): string =>
  layer === undefined
    ? "None"
    : layer.type === "image"
    ? "Picture"
    : layer.type === "custom"
    ? "Drawing"
    : typeof layer.type === "string"
    ? labelOf(layer.type)
    : "Any of some"

/** The patterns that show, from the bottom up. */
const useLayers = (): ReadonlyArray<Pattern.Pattern> => {
  const { look, under } = usePlayground()
  const shown = look.pattern === undefined ? under.pattern : look.pattern
  if (shown === undefined) return look.style === "egg" ? [{ type: "dots", scale: 2.3 }] : [{ type: "rays" }]

  return shown === null ? [] : [shown].flat()
}

export const PatternPanel = () => {
  const { change, nft } = usePlayground()
  const [active, setActive] = useState(0)
  const layers = useLayers()
  const at = Math.max(0, Math.min(active, layers.length - 1))
  const layer = layers[at]

  const write = (next: ReadonlyArray<Pattern.Pattern>) =>
    change({ pattern: next.length === 0 ? null : next.length === 1 ? next[0] : next })
  const set = (next: Pattern.Pattern) =>
    write(layers.length === 0 ? [next] : layers.map((before, i) => i === at ? next : before))

  const special = [
    { type: "any", label: "Varied", Icon: Shuffle, make: (): Pattern.Pattern => ({ type: "any" }) },
    {
      type: "image",
      label: "Picture",
      Icon: Image,
      make: (): Pattern.Pattern => ({ type: "image", url: nft.image.url ?? "" })
    },
    {
      type: "custom",
      label: "Draw",
      Icon: PencilRuler,
      make: (): Pattern.Pattern => ({ type: "custom", draw: drawingOf(firstDrawing) })
    }
  ]

  return (
    <>
      <Group title="Layers">
        <div className="flex gap-1.5">
          <Segmented
            label="Layer"
            className="min-w-0 flex-1"
            of={layers.length === 0 ? ["0"] : layers.map((_, i) => String(i))}
            value={String(at)}
            labelOf={(i) => nameOf(layers[Number(i)])}
            onChange={(i) => setActive(Number(i))}
          />
          {layers.length < most
            ? (
              <Tooltip text="Add a layer on top">
                <Button
                  size="icon"
                  aria-label="Add a layer on top"
                  onClick={() => {
                    write([...layers, { type: "stars", colors: "accents" }])
                    setActive(layers.length)
                  }}
                >
                  <Plus />
                </Button>
              </Tooltip>
            )
            : null}
          {layer === undefined
            ? null
            : (
              <Tooltip text="Remove this layer">
                <Button
                  size="icon"
                  aria-label="Remove this layer"
                  onClick={() => write(layers.filter((_, i) => i !== at))}
                >
                  <Trash2 />
                </Button>
              </Tooltip>
            )}
        </div>
        <Hint>Up to three here, on top of each other. Without any, it is one colour.</Hint>
        <div className="grid grid-cols-3 gap-1.5">
          {special.map(({ Icon, label, make, type }) => (
            <Button
              key={type}
              aria-pressed={layer?.type === type}
              className="px-2 aria-pressed:bg-raised aria-pressed:text-white"
              onClick={() => set(make())}
            >
              <Icon />
              {label}
            </Button>
          ))}
        </div>
      </Group>
      {layer === undefined ? null : (
        <Group title={nameOf(layer)}>
          {layer.type === "custom" ? <CustomDrawing onDraw={(draw) => set({ ...layer, draw })} /> : null}
          <PatternOptions layer={layer} onChange={set} />
        </Group>
      )}
      {patterns.map(({ choices, family }) => (
        <Group key={family} title={family}>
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
        </Group>
      ))}
    </>
  )
}
