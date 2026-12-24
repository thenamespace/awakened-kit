import { useId } from "react"

import { fieldClass } from "./Text.tsx"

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
  const id = useId()

  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-zinc-200">{label}</label>
      <div className="flex gap-1.5">
        <input
          id={id}
          type="url"
          className={fieldClass}
          placeholder="https://"
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        />
        <label className="relative grid h-9 shrink-0 cursor-pointer place-items-center rounded-lg bg-field px-3 text-[13px] text-zinc-300 focus-within:outline-2 focus-within:outline-white hover:text-white">
          Upload
          <input
            type="file"
            accept={accept}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label={`Upload: ${label}`}
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file !== undefined) onChange(URL.createObjectURL(file))
            }}
          />
        </label>
        {value === null ? null : (
          <button
            type="button"
            className="h-9 shrink-0 rounded-lg bg-field px-3 text-[13px] text-zinc-300 hover:text-white"
            onClick={() => onChange(null)}
          >
            Clear
          </button>
        )}
      </div>
      {hint === undefined ? null : <p className="text-xs leading-snug text-quiet">{hint}</p>}
    </div>
  )
}
