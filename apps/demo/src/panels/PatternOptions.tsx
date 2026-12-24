import type { Pattern } from "@awakened-fun/widget"

import { Choice } from "../controls/Choice.tsx"
import { Colors } from "../controls/Color.tsx"
import { File } from "../controls/File.tsx"
import { Slider } from "../controls/Slider.tsx"

const palettes = ["tone", "accents", "own"] as const
const paletteNames = { tone: "Shades of the pack", accents: "The NFT's others", own: "Your own" } as const

const seeds = ["token", "collection"] as const

export const PatternOptions = (
  { layer, onChange }: { readonly layer: Pattern.Pattern; readonly onChange: (layer: Pattern.Pattern) => void }
) => {
  const { angle = 0, colors = "tone", density = 1, scale = 1, seed = "token", strength = 1, vary = 0 } = layer
  const own = typeof colors === "string" ? null : colors

  return (
    <>
      {layer.type === "image"
        ? (
          <File
            label="Picture"
            hint="It repeats, so a tile works best. Its server has to allow other sites to read it."
            value={layer.url === "" ? null : layer.url}
            onChange={(url) => onChange({ ...layer, url: url ?? "" })}
          />
        )
        : (
          <Choice
            label="Colours"
            of={palettes}
            value={own === null ? colors as "tone" | "accents" : "own"}
            labelOf={(value) => paletteNames[value]}
            onChange={(value) => onChange({ ...layer, colors: value === "own" ? ["#ff5d8f", "#ffd23f"] : value })}
          />
        )}
      {own === null ? null : (
        <Colors
          label="Your colours"
          max={5}
          value={own}
          onChange={(value) => onChange({ ...layer, colors: value.length === 0 ? "tone" : value })}
        />
      )}
      <Slider label="Size" min={0.3} max={3} value={scale} onChange={(value) => onChange({ ...layer, scale: value })} />
      <Slider
        label="How close"
        min={0.3}
        max={3}
        value={density}
        onChange={(value) => onChange({ ...layer, density: value })}
      />
      <Slider
        label="Angle"
        min={-90}
        max={90}
        step={1}
        unit="°"
        value={angle}
        onChange={(value) => onChange({ ...layer, angle: value })}
      />
      <Slider
        label="Strength"
        min={0}
        max={1}
        value={strength}
        onChange={(value) => onChange({ ...layer, strength: value })}
      />
      <Slider
        label="Differs per NFT"
        hint="How much the token number changes the angle and the size."
        min={0}
        max={1}
        value={vary}
        onChange={(value) => onChange({ ...layer, vary: value })}
      />
      <Choice
        label="Drawn from"
        hint="The same NFT always gets the same pattern."
        of={seeds}
        value={seed === "collection" ? "collection" : "token"}
        labelOf={(value) => value === "token" ? "The token" : "The collection"}
        onChange={(value) => onChange({ ...layer, seed: value })}
      />
    </>
  )
}
