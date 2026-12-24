export const Toggle = (
  { hint, label, onChange, value }: {
    readonly label: string
    readonly hint?: string | undefined
    readonly value: boolean
    readonly onChange: (value: boolean) => void
  }
) => (
  <label className="flex cursor-pointer items-start justify-between gap-4">
    <span className="grid gap-0.5">
      <span className="text-[13px] font-medium text-zinc-200">{label}</span>
      {hint === undefined ? null : <span className="text-xs leading-snug text-quiet">{hint}</span>}
    </span>
    <input
      type="checkbox"
      className="mt-0.5 size-4 shrink-0 accent-white"
      checked={value}
      onChange={(event) => onChange(event.target.checked)}
    />
  </label>
)
