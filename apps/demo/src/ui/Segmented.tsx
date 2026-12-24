import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"

import { cn } from "./cn.ts"

const track = "gap-0.5 rounded-[10px] bg-field p-0.5"

/** One of a few, all in view. Up to four share a line, and more become a grid. */
export const Segmented = <A extends string | null>(
  { className, isCompact = false, label, labelOf, of, onChange, value }: {
    /** Said by a screen reader. */
    readonly label: string
    readonly of: ReadonlyArray<A>
    readonly value: A
    readonly labelOf: (value: A) => string
    readonly onChange: (value: A) => void
    /** Each option is as wide as its text, on one line. */
    readonly isCompact?: boolean | undefined
    readonly className?: string | undefined
  }
) => (
  <RadioGroup
    aria-label={label}
    value={value}
    onValueChange={(next) => onChange(next)}
    className={cn(isCompact ? "flex w-max shrink-0" : of.length > 4 ? "grid grid-cols-3" : "flex", track, className)}
  >
    {of.map((option) => (
      <Radio.Root
        key={option}
        value={option}
        className={cn(
          "flex h-8 min-w-0 cursor-pointer items-center justify-center rounded-lg text-center text-[13px] leading-none whitespace-nowrap text-quiet transition-colors duration-150 select-none hover:text-white data-checked:bg-raised data-checked:font-medium data-checked:text-white data-checked:shadow-raised",
          isCompact ? "px-3" : "flex-1 px-2"
        )}
      >
        <span className="truncate py-0.5">{labelOf(option)}</span>
      </Radio.Root>
    ))}
  </RadioGroup>
)
