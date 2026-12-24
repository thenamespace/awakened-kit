import { Colors as ColorModule } from "@awakened-fun/widget"

import { Choice } from "../controls/Choice.tsx"
import { Color, Colors } from "../controls/Color.tsx"
import { Slider } from "../controls/Slider.tsx"
import { useSettings } from "../playground/useSettings.ts"

const origins: Readonly<Record<ColorModule.From, string>> = {
  nft: "Main colour",
  "nft-gradient": "Two colours",
  "nft-background": "Background",
  seed: "Token number"
}

export const ColorsPanel = () => {
  const [{ accents, angle = 20, foil, from = "nft", ink, light, mood = "natural" }, change] = useSettings("colors")
  const [start = null, end = null] = typeof foil === "string" ? [foil] : foil ?? []

  return (
    <>
      <Choice
        label="Taken from the NFT"
        hint="The colours are found in its picture. The token number works without one."
        of={ColorModule.origins}
        value={from}
        labelOf={(value) => origins[value]}
        onChange={(value) => change({ from: value, foil: null })}
      />
      <Choice
        label="Mood"
        of={ColorModule.moods}
        value={mood}
        onChange={(value) => change({ mood: value, foil: null })}
      />
      <div className="grid gap-2">
        <Color label="Pack" value={start} onChange={(value) => change({ foil: value })} />
        {start === null ? null : (
          <Color
            label="Pack, other end"
            value={end}
            onChange={(value) => change({ foil: value === null ? start : [start, value] })}
          />
        )}
        <Color label="Text" value={ink ?? null} onChange={(value) => change({ ink: value })} />
        <Color label="Light" value={light ?? null} onChange={(value) => change({ light: value })} />
      </div>
      <Colors
        label="Accents, for patterns with more colours"
        max={5}
        value={accents ?? []}
        onChange={(value) => change({ accents: value.length === 0 ? null : value })}
      />
      <Slider
        label="Direction of a gradient"
        min={0}
        max={360}
        step={5}
        unit="°"
        value={angle}
        onChange={(value) => change({ angle: value })}
      />
    </>
  )
}
