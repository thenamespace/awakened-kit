import { Slider } from "@base-ui/react/slider"
import { type PointerEvent, useState } from "react"

import { fromHsv, hexOf, type Hsv, toHsv } from "./hsv.ts"
import { inputClass } from "./Input.tsx"

const swatches = [
  "#ffffff",
  "#0d0d0f",
  "#ff2e4d",
  "#ff7a1a",
  "#ffc83d",
  "#7ed957",
  "#17c3b2",
  "#3b82f6",
  "#6d4aff",
  "#ff5dbb"
]

const between = (value: number) => Math.min(1, Math.max(0, value))

const knob =
  "block size-4 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.4),0_1px_3px_rgb(0_0_0/0.4)]"

/** A field of one hue, the hue under it, and the colour as text. */
export const ColorPicker = (
  { onChange, value }: { readonly value: string; readonly onChange: (hex: string) => void }
) => {
  const hex = hexOf(value)
  const [kept, setKept] = useState<Hsv>(() => toHsv(hex))
  // Grey and black have no hue of their own, so the last one is kept while they are chosen.
  const now = fromHsv(kept) === hex ? kept : toHsv(hex)
  const [typed, setTyped] = useState<string | null>(null)

  const choose = (over: Partial<Hsv>) => {
    const next = { ...now, ...over }
    setKept(next)
    onChange(fromHsv(next))
  }

  const point = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const { height, left, top, width } = event.currentTarget.getBoundingClientRect()
    choose({ s: between((event.clientX - left) / width), v: between(1 - (event.clientY - top) / height) })
  }

  return (
    <div className="grid gap-3">
      <div
        className="relative h-32 cursor-crosshair touch-none rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white"
        style={{
          background:
            `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), hsl(${now.h} 100% 50%)`
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          point(event)
        }}
        onPointerMove={point}
      >
        {/* The field is for a pointer. These two are the same for a keyboard. */}
        {([["How full", "s"], ["How bright", "v"]] as const).map(([label, part]) => (
          <input
            key={part}
            type="range"
            aria-label={label}
            className="sr-only"
            min={0}
            max={1}
            step={0.02}
            value={now[part]}
            onChange={(event) => choose({ [part]: event.target.valueAsNumber })}
          />
        ))}
        <span
          className={`${knob} pointer-events-none absolute -translate-1/2`}
          style={{ left: `${now.s * 100}%`, top: `${(1 - now.v) * 100}%`, background: hex }}
        />
      </div>
      <Slider.Root min={0} max={359} value={now.h} onValueChange={(h) => choose({ h })}>
        <Slider.Control className="flex h-4 touch-none items-center px-2">
          <Slider.Track
            className="h-3 w-full rounded-full"
            style={{ background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
          >
            <Slider.Thumb
              aria-label="Hue"
              className={`${knob} outline-offset-2 has-focus-visible:outline-2 has-focus-visible:outline-white`}
              style={{ background: `hsl(${now.h} 100% 50%)` }}
            />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
      <input
        aria-label="Colour as text"
        spellCheck={false}
        className={`${inputClass} font-mono text-xs`}
        value={typed ?? value}
        onFocus={(event) => event.currentTarget.select()}
        onBlur={() => setTyped(null)}
        onChange={({ target }) => {
          setTyped(target.value)
          if (CSS.supports("color", target.value)) onChange(target.value)
        }}
      />
      <div className="grid grid-cols-10 gap-1">
        {swatches.map((colour) => (
          <button
            key={colour}
            type="button"
            aria-label={colour}
            className="aspect-square rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)] transition-transform duration-150 hover:scale-115"
            style={{ background: colour }}
            onClick={() => {
              setKept(toHsv(colour))
              onChange(colour)
            }}
          />
        ))}
      </div>
    </div>
  )
}
