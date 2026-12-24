import { type Appearance, Preset } from "@awakened-fun/widget"

import { usePlayground } from "./Playground.tsx"

type Part = "card" | "colors" | "eyes" | "light" | "print" | "button" | "page" | "sound"
type Settings<P extends Part> = NonNullable<Appearance.Appearance[P]>

/** One part of the look with what the preset sets in it, and a way to change it. */
export const useSettings = <P extends Part>(
  part: P
): readonly [settings: Settings<P>, change: (over: Settings<P>) => void] => {
  const { appearance, change } = usePlayground()
  const preset: Appearance.Appearance = Preset.presets[appearance.preset ?? "classic"]
  const own = Object.fromEntries(Object.entries(appearance[part] ?? {}).filter(([, value]) => value !== undefined))

  return [
    { ...preset[part], ...own } as Settings<P>,
    (over) => change({ [part]: { ...appearance[part], ...over } })
  ]
}

/** The patterns that show, from the bottom up. */
export const layersOf = ({ pattern, preset }: Appearance.Appearance) => {
  const under: Appearance.Appearance = Preset.presets[preset ?? "classic"]
  const shown = pattern === undefined ? under.pattern : pattern
  if (shown === undefined) return [{ type: "rays" as const }]

  return shown === null ? [] : [shown].flat()
}
