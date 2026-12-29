import { Light } from "@awakened-fun/widget"

import { Choice } from "../controls/Choice.tsx"
import { Color } from "../controls/Color.tsx"
import { Hint } from "../controls/Field.tsx"
import { File } from "../controls/File.tsx"
import { Slider } from "../controls/Slider.tsx"
import { usePlayground } from "../playground/Playground.tsx"
import { useSettings } from "../playground/useSettings.ts"

export const LightPanel = () => {
  const isCard = (usePlayground().look.style ?? "card") === "card"
  const [settings, change] = useSettings("light")
  const {
    amount = 1,
    field = "rays",
    particleImage = null,
    particles = "foil",
    screen = "dots",
    speed = 1,
    strength = 1
  } = settings
  const [first = null, second = null] = settings.colors ?? []

  return (
    <>
      <Hint>
        Press Play above the preview to see it burst with new settings.
      </Hint>
      {isCard
        ? (
          <>
            <Choice label="Light" of={Light.fields} value={field} onChange={(value) => change({ field: value })} />
            <Choice
              label="Printed as"
              of={Light.screens}
              value={screen}
              onChange={(value) => change({ screen: value })}
            />
          </>
        )
        : null}
      <Slider label="Brightness" min={0} max={2} value={strength} onChange={(value) => change({ strength: value })} />
      <Color
        label="Its colour"
        value={first}
        onChange={(value) => change({ colors: value === null ? null : [value, second ?? value] })}
      />
      {first === null ?
        null :
        (
          <Color
            label="Its other colour"
            value={second}
            onChange={(value) => change({ colors: [first, value ?? first] })}
          />
        )}
      {isCard
        ? (
          <>
            <Choice
              label="What flies out"
              of={Light.particles}
              value={particles}
              onChange={(value) => change({ particles: value })}
            />
            <File
              label="Or your own picture"
              value={particleImage}
              onChange={(url) => change({ particleImage: url })}
            />
            <Slider label="How many" min={0} max={3} value={amount} onChange={(value) => change({ amount: value })} />
          </>
        )
        : null}
      <Slider label="Speed" min={0.5} max={2} unit="×" value={speed} onChange={(value) => change({ speed: value })} />
    </>
  )
}
