import type { Appearance } from "@awakened-fun/widget"

import { Choice } from "../controls/Choice.tsx"
import { Color } from "../controls/Color.tsx"
import { File } from "../controls/File.tsx"
import { PackGrid } from "../controls/PackGrid.tsx"
import { Slider } from "../controls/Slider.tsx"
import { usePlayground } from "../playground/Playground.tsx"
import { useSettings } from "../playground/useSettings.ts"
import { eyes } from "./choices.ts"

export const EyesPanel = () => {
  const { look, nft } = usePlayground()
  const { style: worn = "card" } = look
  const isPack = worn === "card"
  const [{ awakeImage = null, band, eye, image = null, size = 1, style = "visor" }, change] = useSettings("eyes")

  return (
    <>
      {isPack
        ? (
          <PackGrid
            choices={eyes}
            nft={nft}
            value={style}
            onChoose={({ key }) => change({ style: key as NonNullable<Appearance.Eyes["style"]> })}
          />
        )
        : (
          <Choice
            label={worn === "egg" ? "In the dark of the egg" : "In the ice"}
            of={["bare", "pixel", "none"] as const}
            value={style === "pixel" || style === "none" ? style : "bare"}
            labelOf={(value) => ({ bare: "Round", pixel: "Pixels", none: "None" })[value]}
            onChange={(value) => change({ style: value })}
          />
        )}
      <div className="grid gap-2">
        {isPack
          ? <Color label="Band" value={band ?? null} onChange={(value) => change({ band: value ?? undefined })} />
          : null}
        <Color label="Eyes" value={eye ?? null} onChange={(value) => change({ eye: value })} />
      </div>
      <Slider label="Size" min={0.5} max={1.5} value={size} onChange={(value) => change({ size: value })} />
      <File
        label="Your own, asleep"
        hint="A picture with a see-through background, about 2 wide by 1 high."
        value={image}
        onChange={(url) => change({ image: url, style: url === null ? "visor" : "image" })}
      />
      <File label="Your own, awake" value={awakeImage} onChange={(url) => change({ awakeImage: url })} />
    </>
  )
}
