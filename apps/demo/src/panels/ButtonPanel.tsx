import { Choice } from "../controls/Choice.tsx"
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
        labelOf={(value) =>
          ({ bottom: "Middle", "bottom-left": "Left", "bottom-right": "Right", inline: "Inline" })[value]}
        onChange={(value) => change({ position: value })}
      />
    </>
  )
}
