import { Choice } from "../controls/Choice.tsx"
import { Color } from "../controls/Color.tsx"
import { File } from "../controls/File.tsx"
import { Group } from "../controls/Group.tsx"
import { Slider } from "../controls/Slider.tsx"
import { Text } from "../controls/Text.tsx"
import { Toggle } from "../controls/Toggle.tsx"
import { usePlayground } from "../playground/Playground.tsx"
import { useSettings } from "../playground/useSettings.ts"
import { StickerList } from "./StickerList.tsx"

export const PrintPanel = () => {
  const { style = "card" } = usePlayground().look
  // Nothing else is printed on the others.
  const isPack = style === "card"
  const [print, change] = useSettings("print")
  const {
    align = "left",
    barcode = false,
    brand = "awakened",
    edge = "zigzag",
    edition = null,
    font = null,
    label = null,
    letters = "none",
    logo = null,
    stickers = [],
    strip = {},
    subtitle = "{collection}",
    title = "{nft}",
    weight = 700,
    wrap = null
  } = print
  const orNull = (value: string) => value === "" ? null : value

  return (
    <>
      <Group title="Texts">
        <Text
          label="Brand"
          hint={isPack ? undefined : "On the picture that is shared."}
          value={brand ?? ""}
          placeholder="None"
          onChange={(value) => change({ brand: orNull(value) })}
        />
        {!isPack ? null : (
          <>
            <Text
              label="Title"
              hint="{nft} is the name, {collection} the collection and {id} the number."
              value={title ?? ""}
              placeholder="None"
              onChange={(value) => change({ title: orNull(value) })}
            />
            <Text
              label="Line under it"
              value={subtitle ?? ""}
              placeholder="None"
              onChange={(value) => change({ subtitle: orNull(value) })}
            />
            <Text
              label="Top right"
              value={edition ?? ""}
              placeholder="Such as {id}"
              onChange={(value) => change({ edition: orNull(value) })}
            />
          </>
        )}
      </Group>
      <Group title="Type">
        {!isPack ? null : (
          <>
            <Choice
              label="Side"
              of={["left", "center"] as const}
              value={align}
              onChange={(value) => change({ align: value })}
            />
            <Choice
              label="Behind the title"
              hint="Auto puts a plate there only where the pattern would make the text hard to read."
              of={[null, "none", "plate", "band"] as const}
              value={label}
              labelOf={(value) => value === null ? "Auto" : { none: "Nothing", plate: "Plate", band: "Band" }[value]}
              onChange={(value) => change({ label: value })}
            />
          </>
        )}
        <Choice
          label="Letters"
          of={["none", "upper", "lower"] as const}
          value={letters}
          labelOf={(value) => ({ none: "As they are", upper: "ALL CAPITALS", lower: "all small" })[value]}
          onChange={(value) => change({ letters: value })}
        />
        <Slider
          label="Weight"
          min={400}
          max={700}
          step={50}
          value={weight}
          onChange={(value) => change({ weight: value })}
        />
        <Text
          label="Font"
          hint="Any font-family that the page has."
          value={font ?? ""}
          placeholder="The widget's own"
          onChange={(value) => change({ font: orNull(value) })}
        />
      </Group>
      {!isPack ? null : (
        <>
          <Group title="Tear strip">
            <Text
              label="Text on the tear strip"
              value={strip.text ?? ""}
              placeholder="Pull to open"
              onChange={(value) => change({ strip: { ...strip, text: orNull(value) ?? undefined } })}
            />
            <div className="grid gap-2">
              <Color
                label="Tear strip"
                value={strip.color ?? null}
                onChange={(value) => change({ strip: { ...strip, color: value } })}
              />
              <Color
                label="Its text"
                value={strip.ink ?? null}
                onChange={(value) => change({ strip: { ...strip, ink: value } })}
              />
            </div>
          </Group>
          <Group title="Pack">
            <Choice
              label="Ends of the pack"
              of={["zigzag", "straight", "wave"] as const}
              value={edge}
              onChange={(value) => change({ edge: value })}
            />
            <Toggle label="Barcode" value={barcode} onChange={(value) => change({ barcode: value })} />
          </Group>
          <StickerList stickers={stickers} onChange={(value) => change({ stickers: value })} />
        </>
      )}
      <Group title="Your own pictures">
        <File label="Logo" hint="In place of the brand name." value={logo} onChange={(url) => change({ logo: url })} />
        {!isPack ? null : (
          <>
            <File
              label="Your picture over the whole pack"
              hint="2 wide by 3 high, at best 768 by 1152. It replaces the colours and the patterns."
              value={wrap}
              onChange={(url) => change({ wrap: url })}
            />
          </>
        )}
      </Group>
    </>
  )
}
