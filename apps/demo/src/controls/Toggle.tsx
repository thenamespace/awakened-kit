import { Switch } from "@base-ui/react/switch"

import { labelClass } from "./Field.tsx"

export const Toggle = (
  { hint, label, onChange, value }: {
    readonly label: string
    readonly hint?: string | undefined
    readonly value: boolean
    readonly onChange: (value: boolean) => void
  }
) => (
  <label className="flex min-h-9 cursor-pointer items-center justify-between gap-4">
    <span className="grid gap-0.5">
      <span className={labelClass}>{label}</span>
      {hint === undefined ? null : <span className="text-xs leading-snug text-pretty text-quiet">{hint}</span>}
    </span>
    <Switch.Root
      checked={value}
      onCheckedChange={(next) => onChange(next)}
      className="h-5 w-8.5 shrink-0 cursor-pointer rounded-full bg-raised p-0.5 transition-colors duration-150 data-checked:bg-white"
    >
      <Switch.Thumb className="block size-4 rounded-full bg-zinc-300 transition-[translate,background-color] duration-150 data-checked:translate-x-3.5 data-checked:bg-zinc-950" />
    </Switch.Root>
  </label>
)
