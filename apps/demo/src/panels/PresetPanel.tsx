import type { Preset } from "@awakened-fun/widget"

import { PackGrid } from "../controls/PackGrid.tsx"
import { usePlayground } from "../playground/Playground.tsx"
import { presets } from "./choices.ts"

export const PresetPanel = () => {
  const { appearance, nft, startFrom } = usePlayground()

  return (
    <>
      <PackGrid
        choices={presets}
        nft={nft}
        value={appearance.preset ?? "classic"}
        onChoose={({ key }) => startFrom(key as Preset.Name)}
      />
      <p className="text-xs leading-snug text-quiet">
        A preset sets everything at once. What you change after it wins, so start from the one that is closest.
      </p>
    </>
  )
}
