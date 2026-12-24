import { useId } from "react"

/** A colour, or `null` to leave it to the widget. */
export const Color = (
  { label, onChange, value }: {
    readonly label: string
    readonly value: string | null
    readonly onChange: (value: string | null) => void
  }
) => {
  const id = useId()

  return (
    <div className="flex h-8 items-center gap-3">
      <label htmlFor={id} className="flex-1 text-[13px] font-medium text-zinc-200">{label}</label>
      {value === null
        ? <span className="text-xs text-quiet">Automatic</span>
        : (
          <button
            type="button"
            className="text-xs text-quiet underline underline-offset-2"
            onClick={() => onChange(null)}
          >
            Reset
          </button>
        )}
      <input
        id={id}
        type="color"
        className="h-8 w-11 shrink-0 cursor-pointer rounded-lg border-0 bg-field p-1"
        value={/^#[\da-f]{6}$/iu.test(value ?? "") ? value ?? undefined : "#808080"}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

/** Several colours in a row. */
export const Colors = (
  { label, max, onChange, value }: {
    readonly label: string
    readonly max: number
    readonly value: ReadonlyArray<string>
    readonly onChange: (value: ReadonlyArray<string>) => void
  }
) => (
  <div className="grid gap-1.5">
    <div className="text-[13px] font-medium text-zinc-200">{label}</div>
    <div className="flex flex-wrap gap-2">
      {value.map((colour, i) => (
        <span key={i} className="flex items-center rounded-lg bg-field pr-1">
          <input
            type="color"
            aria-label={`${label}, colour ${i + 1}`}
            className="h-8 w-10 cursor-pointer border-0 bg-transparent p-1"
            value={/^#[\da-f]{6}$/iu.test(colour) ? colour : "#808080"}
            onChange={(event) => onChange(value.map((before, j) => i === j ? event.target.value : before))}
          />
          <button
            type="button"
            aria-label={`Remove colour ${i + 1}`}
            className="px-1.5 text-quiet hover:text-white"
            onClick={() => onChange(value.filter((_, j) => i !== j))}
          >
            ×
          </button>
        </span>
      ))}
      {value.length < max
        ? (
          <button
            type="button"
            className="h-8 rounded-lg bg-field px-3 text-[13px] text-zinc-300 hover:text-white"
            onClick={() =>
              onChange([...value, ["#ff5d8f", "#ffd23f", "#3bceac", "#4d7cfe", "#ffffff"][value.length] ?? "#ffffff"])}
          >
            Add
          </button>
        )
        : null}
    </div>
  </div>
)
