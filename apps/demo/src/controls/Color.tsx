import { Plus, RotateCcw, X } from "lucide-react"

import { Button } from "../ui/Button.tsx"
import { ColorPicker } from "../ui/ColorPicker.tsx"
import { Popover } from "../ui/Popover.tsx"
import { Swatch } from "../ui/Swatch.tsx"
import { Tooltip } from "../ui/Tooltip.tsx"
import { labelClass } from "./Field.tsx"

/** A colour, or `null` to leave it to the widget. */
export const Color = (
  { label, onChange, value }: {
    readonly label: string
    readonly value: string | null
    readonly onChange: (value: string | null) => void
  }
) => (
  <div className="flex h-9 items-center gap-1">
    <span className={`${labelClass} flex-1 truncate`}>{label}</span>
    {value === null ? null : (
      <Tooltip text="Automatic again">
        <Button look="ghost" size="small-icon" aria-label={`${label}: automatic again`} onClick={() => onChange(null)}>
          <RotateCcw />
        </Button>
      </Tooltip>
    )}
    <Popover
      label={label}
      trigger={
        <Button aria-label={`${label}: ${value ?? "automatic"}`} className="w-28 justify-start px-2 font-normal">
          <Swatch color={value} />
          <span className={value === null ? "text-quiet" : "truncate font-mono text-xs"}>{value ?? "Automatic"}</span>
        </Button>
      }
    >
      <ColorPicker value={value ?? "#808080"} onChange={onChange} />
    </Popover>
  </div>
)

const next = ["#ff5d8f", "#ffd23f", "#3bceac", "#4d7cfe", "#ffffff"]

/** Several colours in a row. */
export const Colors = (
  { label, max, onChange, value }: {
    readonly label: string
    readonly max: number
    readonly value: ReadonlyArray<string>
    readonly onChange: (value: ReadonlyArray<string>) => void
  }
) => (
  <div className="grid gap-1.5">
    <div className={labelClass}>{label}</div>
    <div className="flex flex-wrap gap-1.5">
      {value.map((colour, i) => (
        <Popover
          key={i}
          align="start"
          label={`${label}, colour ${i + 1}`}
          trigger={
            <Button size="icon" aria-label={`${label}, colour ${i + 1}: ${colour}`}>
              <Swatch color={colour} />
            </Button>
          }
        >
          <div className="grid gap-3">
            <ColorPicker
              value={colour}
              onChange={(hex) => onChange(value.map((before, j) => i === j ? hex : before))}
            />
            <Button size="small" onClick={() => onChange(value.filter((_, j) => i !== j))}>
              <X />Remove
            </Button>
          </div>
        </Popover>
      ))}
      {value.length < max
        ? (
          <Button
            size="icon"
            look="ghost"
            aria-label={`Add a colour to ${label}`}
            onClick={() => onChange([...value, next[value.length] ?? "#ffffff"])}
          >
            <Plus />
          </Button>
        )
        : null}
    </div>
  </div>
)
