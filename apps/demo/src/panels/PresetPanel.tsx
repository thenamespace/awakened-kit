import type { Preset } from "@awakened-fun/widget"

import { Hint } from "../controls/Field.tsx"
import { PackGrid } from "../controls/PackGrid.tsx"
import { usePlayground } from "../playground/Playground.tsx"
import { presets } from "./choices.ts"

export const PresetPanel = () => {
  const { look, nft, startFrom } = usePlayground()

  return (
    <>
      <Hint>A preset sets everything at once, and what you change after it wins.</Hint>
      <PackGrid
        choices={presets}
        nft={nft}
        value={look.preset ?? "classic"}
        onChoose={({ key }) => startFrom({ preset: key as Preset.Name })}
      />
    </>
  )
}
