import { type Appearance, Preset } from "@awakened-fun/widget"

import { usePlayground } from "./Playground.tsx"

/** What a look starts from. `auto` is another one for each NFT, so there is nothing to show of it here. */
export const presetOf = ({ preset = "classic" }: Appearance.Appearance): Appearance.Appearance =>
  preset === "auto" ? {} : Preset.presets[preset]

type Part = "card" | "colors" | "eyes" | "light" | "print" | "button" | "page" | "sound"
type Settings<P extends Part> = NonNullable<Appearance.Appearance[P]>

/** One part of the look with what the preset sets in it, and a way to change it. */
export const useSettings = <P extends Part>(
  part: P
): readonly [settings: Settings<P>, change: (over: Settings<P>) => void] => {
  const { appearance, change } = usePlayground()
  const preset = presetOf(appearance)
  const own = Object.fromEntries(Object.entries(appearance[part] ?? {}).filter(([, value]) => value !== undefined))

  return [
    { ...preset[part], ...own } as Settings<P>,
    (over) => change({ [part]: { ...appearance[part], ...over } })
  ]
}

/** The patterns that show, from the bottom up. */
export const layersOf = (appearance: Appearance.Appearance) => {
  const shown = appearance.pattern === undefined ? presetOf(appearance).pattern : appearance.pattern
  if (shown === undefined) return [{ type: "rays" as const }]

  return shown === null ? [] : [shown].flat()
}
