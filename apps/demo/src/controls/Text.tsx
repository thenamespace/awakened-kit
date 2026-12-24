import { useId } from "react"

export const fieldClass =
  "h-9 w-full min-w-0 rounded-lg border-0 bg-field px-3 text-[13px] text-white placeholder:text-zinc-500"

/** Empty means not set, so the placeholder says what shows then. */
export const Text = (
  { hint, label, onChange, placeholder, value }: {
    readonly label: string
    readonly hint?: string | undefined
    readonly placeholder?: string | undefined
    readonly value: string
    readonly onChange: (value: string) => void
  }
) => {
  const id = useId()

  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-zinc-200">{label}</label>
      <input
        id={id}
        className={fieldClass}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint === undefined ? null : <p className="text-xs leading-snug text-quiet">{hint}</p>}
    </div>
  )
}
