import type { Appearance } from "@awakened-fun/widget"

import { usePlayground } from "./Playground.tsx"

type Part = "card" | "colors" | "eyes" | "light" | "print" | "button" | "page" | "sound" | "share"
type Settings<P extends Part> = NonNullable<Appearance.Appearance[P]>

/** One part of the look with what the preset sets in it, and a way to change it. */
export const useSettings = <P extends Part>(
  part: P
): readonly [settings: Settings<P>, change: (over: Settings<P>) => void] => {
  const { change, look, under } = usePlayground()
  const own = Object.fromEntries(Object.entries(look[part] ?? {}).filter(([, value]) => value !== undefined))

  return [
    { ...under[part], ...own } as Settings<P>,
    (over) => change({ [part]: { ...look[part], ...over } })
  ]
}
