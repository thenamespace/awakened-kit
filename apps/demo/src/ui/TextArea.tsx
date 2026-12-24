import { Field } from "@base-ui/react/field"

import { cn } from "./cn.ts"
import { inputClass } from "./Input.tsx"

/** Several lines of code. */
export const TextArea = (
  { onChange, placeholder, rows, value }: {
    readonly rows: number
    readonly value: string
    readonly placeholder?: string | undefined
    readonly onChange: (value: string) => void
  }
) => (
  <Field.Control
    render={<textarea rows={rows} spellCheck={false} />}
    className={cn(inputClass, "h-auto resize-y p-3 font-mono text-xs leading-relaxed")}
    placeholder={placeholder}
    value={value}
    onValueChange={onChange}
  />
)
