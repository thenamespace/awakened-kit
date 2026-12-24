import { Choice } from "../controls/Choice.tsx"
import { Color } from "../controls/Color.tsx"
import { File } from "../controls/File.tsx"
import { Slider } from "../controls/Slider.tsx"
import { Text } from "../controls/Text.tsx"
import { useSettings } from "../playground/useSettings.ts"

export const ButtonPanel = () => {
  const [{ position = "bottom", style = "bar", theme = "dark" }, change] = useSettings("button")

  return (
    <>
      <Choice
        label="Size"
        of={["bar", "pill", "icon"] as const}
        value={style}
        onChange={(value) => change({ style: value })}
      />
      <Choice
        label="Colour"
        of={["dark", "light", "pack"] as const}
        value={theme}
        onChange={(value) => change({ theme: value })}
      />
      <Choice
        label="Place"
        hint="Inline leaves it where it is in your page."
        of={["bottom", "bottom-left", "bottom-right", "inline"] as const}
        value={position}
        onChange={(value) => change({ position: value })}
      />
    </>
  )
}

export const PagePanel = () => {
  const [{ blur = 0, color, dim = 0.8, font = null, image = null }, change] = useSettings("page")

  return (
    <>
      <Slider
        label="Dim the page"
        min={0.4}
        max={1}
        step={0.01}
        value={dim}
        onChange={(value) => change({ dim: value })}
      />
      <Slider
        label="Blur the page"
        min={0}
        max={24}
        step={1}
        unit=" px"
        value={blur}
        onChange={(value) => change({ blur: value })}
      />
      <Color label="Dims to" value={color ?? null} onChange={(value) => change({ color: value ?? undefined })} />
      <File label="A picture behind it" value={image} onChange={(url) => change({ image: url })} />
      <Text
        label="Font of the texts"
        hint="Any font-family that the page has."
        value={font ?? ""}
        placeholder="The widget's own"
        onChange={(value) => change({ font: value === "" ? null : value })}
      />
    </>
  )
}
