import type { Material } from "@awakened-fun/widget"

import { Choice } from "../controls/Choice.tsx"
import { File } from "../controls/File.tsx"
import { PackGrid } from "../controls/PackGrid.tsx"
import { Slider } from "../controls/Slider.tsx"
import { Toggle } from "../controls/Toggle.tsx"
import { usePlayground } from "../playground/Playground.tsx"
import { materials } from "./choices.ts"

const places = ["all", "pattern", "print"] as const
const placeNames = { all: "The whole pack", pattern: "The pattern", print: "The text" } as const

const settingsOf = (material: Material.Name | Material.Material | undefined): Material.Material =>
  typeof material === "string" ? { type: material } : material ?? {}

export const MaterialPanel = () => {
  const { change, look, nft, under } = usePlayground()
  // A shell has no folds, and nothing on it stands out.
  const isEgg = look.style === "egg"
  const own = settingsOf(look.material)
  const preset = settingsOf(under.material)
  const { emboss = 0, embossMap = null, on = "all", shine = null, shineMap = null, type = "foil", wrinkles = 1 } =
    own.type === undefined ? { ...preset, ...own } : own
  const set = (over: Material.Material) => change({ material: { ...own, ...over } })

  return (
    <>
      <PackGrid
        choices={materials}
        nft={nft}
        value={type}
        onChoose={({ key }) => set({ type: key as Material.Name })}
      />
      {isEgg ? null : (
        <Choice
          label="Where it is"
          hint="Around it the pack is matte, as with a stamp of foil on paper."
          of={places}
          value={on}
          labelOf={(value) => placeNames[value]}
          onChange={(value) => set({ on: value })}
        />
      )}
      <Toggle label="Its own shine" value={shine === null} onChange={(value) => set({ shine: value ? null : 0.6 })} />
      {shine === null
        ? null
        : <Slider label="Shine" min={0} max={1} value={shine} onChange={(value) => set({ shine: value })} />}
      {isEgg ? null : (
        <>
          <Slider label="Folds" min={0} max={2} value={wrinkles} onChange={(value) => set({ wrinkles: value })} />
          <Slider
            label="Emboss"
            hint="Below zero the pattern is pressed in, above it stands out."
            min={-1}
            max={1}
            value={emboss}
            onChange={(value) => set({ emboss: value })}
          />
          <File
            label="Shine map"
            hint="It shines where the picture is white."
            value={shineMap}
            onChange={(url) => set({ shineMap: url })}
          />
          <File
            label="Emboss map"
            hint="It stands out where the picture is white."
            value={embossMap}
            onChange={(url) => set({ embossMap: url })}
          />
        </>
      )}
    </>
  )
}
