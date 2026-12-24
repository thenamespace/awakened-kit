import { Segmented } from "../ui/Segmented.tsx"
import { Hint, labelClass } from "./Field.tsx"

const text = (value: string | null) => {
  const words = (value ?? "none").replaceAll("-", " ")

  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** One of a few, all in view. */
export const Choice = <A extends string | null>(
  { hint, label, labelOf = text, of, onChange, value }: {
    readonly label: string
    readonly hint?: string | undefined
    readonly of: ReadonlyArray<A>
    readonly value: A
    readonly labelOf?: ((value: A) => string) | undefined
    readonly onChange: (value: A) => void
  }
) => (
  <div className="grid gap-1.5">
    <div aria-hidden="true" className={labelClass}>{label}</div>
    <Segmented label={label} of={of} value={value} labelOf={labelOf} onChange={onChange} />
    {hint === undefined ? null : <Hint>{hint}</Hint>}
  </div>
)
