import { useId } from "react"

/** A number between two others. */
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
  const id = useId()

  return (
    <div className="grid gap-1.5">
      <div className="flex justify-between text-[13px]">
        <label htmlFor={id} className="font-medium text-zinc-200">{label}</label>
        <output htmlFor={id} className="text-quiet tabular-nums">{Number(value.toFixed(2))}{unit}</output>
      </div>
      <input
        id={id}
        type="range"
        className="h-5 w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
      {hint === undefined ? null : <p className="text-xs leading-snug text-quiet">{hint}</p>}
    </div>
  )
}
