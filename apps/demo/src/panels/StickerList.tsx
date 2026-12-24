import type { Appearance } from "@awakened-fun/widget"
import { Plus, Trash2 } from "lucide-react"

import { Choice } from "../controls/Choice.tsx"
import { Color } from "../controls/Color.tsx"
import { File } from "../controls/File.tsx"
import { Group } from "../controls/Group.tsx"
import { Slider } from "../controls/Slider.tsx"
import { Text } from "../controls/Text.tsx"
import { Button } from "../ui/Button.tsx"

const shapes = ["burst", "circle", "pill", "square"] as const

const StickerFields = (
  { onChange, onRemove, sticker }: {
    readonly sticker: Appearance.Sticker
    readonly onChange: (sticker: Appearance.Sticker) => void
    readonly onRemove: () => void
  }
) => (
  <div className="grid gap-3 rounded-xl border border-line p-3">
    <Text label="Text" value={sticker.text ?? ""} onChange={(text) => onChange({ ...sticker, text })} />
    <Choice
      label="Shape"
      of={shapes}
      value={sticker.shape ?? "burst"}
      onChange={(shape) => onChange({ ...sticker, shape })}
    />
    <div className="grid gap-1.5">
      <Slider
        label="From the left"
        min={0}
        max={1}
        step={0.01}
        value={sticker.x}
        onChange={(x) => onChange({ ...sticker, x })}
      />
      <Slider
        label="From the top"
        min={0}
        max={1}
        step={0.01}
        value={sticker.y}
        onChange={(y) => onChange({ ...sticker, y })}
      />
      <Slider
        label="Size"
        min={0.1}
        max={0.8}
        step={0.01}
        value={sticker.size ?? 0.3}
        onChange={(size) => onChange({ ...sticker, size })}
      />
      <Slider
        label="Angle"
        min={-45}
        max={45}
        step={1}
        unit="°"
        value={sticker.angle ?? 0}
        onChange={(angle) => onChange({ ...sticker, angle })}
      />
    </div>
    <div>
      <Color
        label="Colour"
        value={sticker.color ?? null}
        onChange={(color) => onChange({ ...sticker, color: color ?? undefined })}
      />
      <Color
        label="Its text"
        value={sticker.ink ?? null}
        onChange={(ink) => onChange({ ...sticker, ink: ink ?? undefined })}
      />
    </div>
    <File
      label="Or a picture"
      value={sticker.image ?? null}
      onChange={(image) => onChange({ ...sticker, image: image ?? undefined })}
    />
    <Button look="ghost" size="small" className="justify-self-start" onClick={onRemove}>
      <Trash2 />
      Remove
    </Button>
  </div>
)

export const StickerList = (
  { onChange, stickers }: {
    readonly stickers: ReadonlyArray<Appearance.Sticker>
    readonly onChange: (stickers: ReadonlyArray<Appearance.Sticker>) => void
  }
) => (
  <Group title="Stickers">
    {stickers.map((sticker, i) => (
      <StickerFields
        key={i}
        sticker={sticker}
        onChange={(next) => onChange(stickers.map((before, j) => i === j ? next : before))}
        onRemove={() => onChange(stickers.filter((_, j) => i !== j))}
      />
    ))}
    <Button
      onClick={() =>
        onChange([...stickers, { text: "NEW!", x: 0.8, y: 0.6, angle: 12, color: "#ff2e4d", ink: "#ffffff" }])}
    >
      <Plus />
      Add a sticker
    </Button>
  </Group>
)
