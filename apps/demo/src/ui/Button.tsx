import { Button as Base } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"

import { cn } from "./cn.ts"

const button = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap transition-[background-color,color,scale] duration-150 active:scale-[0.97] data-disabled:pointer-events-none data-disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      look: {
        primary: "bg-white text-zinc-950 hover:bg-zinc-200",
        field: "bg-field text-zinc-200 hover:bg-field-hover hover:text-white",
        ghost: "text-quiet hover:bg-field hover:text-white"
      },
      size: {
        small: "h-7 px-2.5 text-xs [&_svg]:size-3.5",
        medium: "h-9 px-3",
        icon: "size-9",
        "small-icon": "size-7 [&_svg]:size-3.5"
      }
    },
    defaultVariants: { look: "field", size: "medium" }
  }
)

export const Button = (
  { className, look, size, ...rest }:
    & Omit<ComponentProps<typeof Base>, "className">
    & VariantProps<typeof button>
    & { readonly className?: string | undefined }
) => <Base className={cn(button({ look, size }), className)} {...rest} />
