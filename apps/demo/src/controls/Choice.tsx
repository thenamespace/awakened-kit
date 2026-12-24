import { Row } from "./Row.tsx"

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
  <Row label={label} hint={hint}>
    <fieldset aria-label={label} className="flex flex-wrap gap-1.5">
      {of.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className="rounded-lg bg-field px-2.5 py-1.5 text-[13px] text-zinc-300 hover:text-white aria-pressed:bg-white aria-pressed:text-black"
        >
          {labelOf(option)}
        </button>
      ))}
    </fieldset>
  </Row>
)
