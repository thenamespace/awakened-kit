import { TextArea } from "../ui/TextArea.tsx"
import { Field } from "./Field.tsx"

/** A text of a few lines. Empty means not set, so the placeholder says what shows then. */
export const LongText = (
  { hint, label, onChange, placeholder, value }: {
    readonly label: string
    readonly hint?: string | undefined
    readonly placeholder?: string | undefined
    readonly value: string
    readonly onChange: (value: string) => void
  }
) => (
  <Field label={label} hint={hint}>
    <TextArea rows={4} value={value} placeholder={placeholder} onChange={onChange} />
  </Field>
)
