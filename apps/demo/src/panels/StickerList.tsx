import type { Appearance } from "@awakened-fun/widget"

import { Choice } from "../controls/Choice.tsx"
import { Color } from "../controls/Color.tsx"
import { File } from "../controls/File.tsx"
import { Slider } from "../controls/Slider.tsx"
import { Text } from "../controls/Text.tsx"

const shapes = ["burst", "circle", "pill", "square"] as const

const StickerFields = (
  { onChange, onRemove, sticker }: {
    readonly sticker: Appearance.Sticker
    readonly onChange: (sticker: Appearance.Sticker) => void
    readonly onRemove: () => void
  }
) => (
  <div className="grid gap-4 rounded-xl border border-line p-3">
    <Text label="Text" value={sticker.text ?? ""} onChange={(text) => onChange({ ...sticker, text })} />
    <File
      label="Or a picture"
      value={sticker.image ?? null}
      onChange={(image) => onChange({ ...sticker, image: image ?? undefined })}
    />
    <Choice
      label="Shape"
      of={shapes}
      value={sticker.shape ?? "burst"}
      onChange={(shape) => onChange({ ...sticker, shape })}
    />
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
    <button
      type="button"
      className="justify-self-start text-[13px] text-quiet underline underline-offset-2"
      onClick={onRemove}
    >
      Remove the sticker
    </button>
  </div>
)

export const StickerList = (
  { onChange, stickers }: {
    readonly stickers: ReadonlyArray<Appearance.Sticker>
    readonly onChange: (stickers: ReadonlyArray<Appearance.Sticker>) => void
  }
) => (
  <div className="grid gap-2">
    <div className="text-[13px] font-medium text-zinc-200">Stickers</div>
    {stickers.map((sticker, i) => (
      <StickerFields
        key={i}
        sticker={sticker}
        onChange={(next) => onChange(stickers.map((before, j) => i === j ? next : before))}
        onRemove={() => onChange(stickers.filter((_, j) => i !== j))}
      />
    ))}
    <button
      type="button"
      className="h-9 justify-self-start rounded-lg bg-field px-3 text-[13px] text-zinc-300 hover:text-white"
      onClick={() =>
        onChange([...stickers, { text: "NEW!", x: 0.8, y: 0.68, angle: 12, color: "#ff2e4d", ink: "#ffffff" }])}
    >
      Add a sticker
    </button>
  </div>
)
