import { Appearance } from "@awakened-fun/widget"

import { Choice } from "../controls/Choice.tsx"
import { Color } from "../controls/Color.tsx"
import { File } from "../controls/File.tsx"
import { Slider } from "../controls/Slider.tsx"
import { Toggle } from "../controls/Toggle.tsx"
import { useSettings } from "../playground/useSettings.ts"
import { FactChoice } from "./FactChoice.tsx"

export const CardPanel = () => {
  const [settings, change] = useSettings("card")
  const {
    back = null,
    border = null,
    corners = 0.4,
    facts,
    holo = "rainbow",
    holoStrength = 1,
    ink = null,
    isLifted = true,
    layout = "plate",
    paper = null,
    pattern = true
  } = settings

  return (
    <>
      <Choice
        label="Layout"
        of={Appearance.cardLayouts}
        value={layout}
        onChange={(value) => change({ layout: value })}
      />
      <Choice
        label="Holographic finish"
        of={Appearance.holos}
        value={holo}
        onChange={(value) => change({ holo: value })}
      />
      <Slider
        label="Its strength"
        min={0}
        max={2}
        value={holoStrength}
        onChange={(value) => change({ holoStrength: value })}
      />
      <Slider label="Round corners" min={0} max={1} value={corners} onChange={(value) => change({ corners: value })} />
      <div className="grid gap-2">
        <Color label="Border" value={border} onChange={(value) => change({ border: value })} />
        <Color label="Plate" value={paper} onChange={(value) => change({ paper: value })} />
        <Color label="Text" value={ink} onChange={(value) => change({ ink: value })} />
      </div>
      <Toggle
        label="Lift the character out"
        hint="Works for pictures with a plain background."
        value={isLifted}
        onChange={(value) => change({ isLifted: value })}
      />
      <Toggle label="The pattern on the back" value={pattern} onChange={(value) => change({ pattern: value })} />
      <File label="Your own back" hint="63 wide by 88 high." value={back} onChange={(url) => change({ back: url })} />
      <FactChoice value={facts} onChange={(value) => change({ facts: value })} />
    </>
  )
}
