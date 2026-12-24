import { Input } from "../ui/Input.tsx"
import { Field } from "./Field.tsx"

/** Empty means not set, so the placeholder says what shows then. */
export const Text = (
  { hint, label, onChange, placeholder, value }: {
    readonly label: string
    readonly hint?: string | undefined
    readonly placeholder?: string | undefined
    readonly value: string
    readonly onChange: (value: string) => void
  }
) => (
  <Field label={label} hint={hint}>
    <Input value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
  </Field>
)
