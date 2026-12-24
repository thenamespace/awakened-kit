import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

/** Class names, where a later one wins over an earlier one that sets the same thing. */
export const cn = (...names: ReadonlyArray<ClassValue>): string => twMerge(clsx(names))
