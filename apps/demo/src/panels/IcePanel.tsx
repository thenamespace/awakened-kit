import { Appearance } from "@awakened-fun/widget"

import { Choice } from "../controls/Choice.tsx"
import { Slider } from "../controls/Slider.tsx"
import { useSettings } from "../playground/useSettings.ts"
import { FactChoice } from "./FactChoice.tsx"

export const IcePanel = () => {
  const [{ crystals = "ferns", facts, frost = 0.6, shape = "block", type = "clear" }, change] = useSettings("ice")

  return (
    <>
      <Choice
        label="Ice"
        hint={type === "tinted" ? "In the colour of the NFT, or the one you set in Colours." : undefined}
        of={Appearance.iceTypes}
        value={type}
        onChange={(value) => change({ type: value })}
      />
      <Choice
        label="Shape"
        of={Appearance.iceShapes}
        value={shape}
        labelOf={(value) => ({ block: "Block", chunk: "Rough chunk" })[value]}
        onChange={(value) => change({ shape: value })}
      />
      <Slider label="Frost" min={0} max={1} value={frost} onChange={(value) => change({ frost: value })} />
      <Choice
        label="What grew in the frost"
        of={Appearance.crystals}
        value={crystals}
        labelOf={(value) => ({ ferns: "Feathers", stars: "Stars", plain: "Nothing" })[value]}
        onChange={(value) => change({ crystals: value })}
      />
      <FactChoice value={facts} onChange={(value) => change({ facts: value })} />
    </>
  )
}
