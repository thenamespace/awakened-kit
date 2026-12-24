import { Slider as Base } from "@base-ui/react/slider"

import { Hint } from "./Field.tsx"

/** A number between two others. The whole bar is the handle, with its name and its value inside. */
export const Slider = (
  { hint, label, max, min, onChange, step = 0.05, unit = "", value }: {
    readonly label: string
    readonly hint?: string | undefined
    readonly min: number
    readonly max: number
    readonly step?: number | undefined
    readonly unit?: string | undefined
    readonly value: number
    readonly onChange: (value: number) => void
  }
) => {
  const shown = `${Number(value.toFixed(2))}${unit}`

  return (
    <div className="grid gap-1.5">
      <Base.Root min={min} max={max} step={step} value={value} onValueChange={(next) => onChange(next)}>
        <Base.Control className="group relative h-9 cursor-ew-resize touch-none overflow-hidden rounded-lg bg-field transition-colors duration-150 select-none hover:bg-field-hover has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white">
          <Base.Track className="h-full w-full">
            <Base.Indicator className="h-full bg-white/10" />
            <Base.Thumb
              getAriaValueText={() => shown}
              className="h-4 w-0.5 rounded-full bg-transparent outline-none group-hover:bg-white/60 group-data-dragging:bg-white"
            />
          </Base.Track>
          <span className="pointer-events-none absolute inset-0 flex items-center justify-between gap-3 px-3 text-[13px]">
            <Base.Label className="truncate font-medium text-zinc-200">{label}</Base.Label>
            <span aria-hidden="true" className="text-zinc-300 tabular-nums">{shown}</span>
          </span>
        </Base.Control>
      </Base.Root>
      {hint === undefined ? null : <Hint>{hint}</Hint>}
    </div>
  )
}
