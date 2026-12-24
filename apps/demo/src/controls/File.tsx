import { Upload, X } from "lucide-react"
import { useRef } from "react"

import { Button } from "../ui/Button.tsx"
import { Input } from "../ui/Input.tsx"
import { Field } from "./Field.tsx"

/** A link, or a file from this computer. The file stays in this page. */
export const File = (
  { accept = "image/*", hint, label, onChange, value }: {
    readonly label: string
    readonly hint?: string | undefined
    readonly accept?: string | undefined
    readonly value: string | null
    readonly onChange: (url: string | null) => void
  }
) => {
  const chooser = useRef<HTMLInputElement>(null)
  const isUploaded = value?.startsWith("blob:") === true

  return (
    <Field label={label} hint={hint}>
      <div className="flex gap-1.5">
        <Input
          type="url"
          placeholder="Paste a link"
          value={isUploaded ? "Your file" : value ?? ""}
          readOnly={isUploaded}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        />
        <input
          ref={chooser}
          type="file"
          accept={accept}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file !== undefined) onChange(URL.createObjectURL(file))
            event.target.value = ""
          }}
        />
        {value === null
          ? (
            <Button size="icon" aria-label={`Upload: ${label}`} onClick={() => chooser.current?.click()}>
              <Upload />
            </Button>
          )
          : (
            <Button size="icon" aria-label={`Clear: ${label}`} onClick={() => onChange(null)}>
              <X />
            </Button>
          )}
      </div>
    </Field>
  )
}
