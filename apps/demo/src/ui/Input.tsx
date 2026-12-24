import { Input as Base } from "@base-ui/react/input"
import type { ComponentProps } from "react"

import { cn } from "./cn.ts"

export const inputClass =
  "h-9 w-full min-w-0 rounded-lg border border-line bg-field px-3 text-[13px] text-white outline-none transition-colors duration-150 placeholder:text-zinc-500 hover:border-white/20 focus:border-white/60"

export const Input = (
  { className, ...rest }: Omit<ComponentProps<typeof Base>, "className"> & { readonly className?: string | undefined }
) => <Base className={cn(inputClass, className)} {...rest} />
