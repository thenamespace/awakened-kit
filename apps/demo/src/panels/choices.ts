import { Appearance, Material, Pattern, Preset } from "@awakened-fun/widget"

import type { PackChoice } from "../controls/PackGrid.tsx"
import type { Look } from "../playground/looks.ts"

export const labelOf = (name: string): string => {
  const words = name.replaceAll("-", " ")

  return words.charAt(0).toUpperCase() + words.slice(1)
}

const choicesOf = <A extends string>(
  names: ReadonlyArray<A>,
  appearanceOf: (name: A) => Look
): ReadonlyArray<PackChoice & { readonly key: A }> =>
  names.map((name) => ({ key: name, label: labelOf(name), appearance: appearanceOf(name) }))

export const styles = choicesOf(Appearance.styles, (style) => ({ style }))

export const presets = choicesOf(Preset.names, (preset) => ({ preset }))

/** These look flat in shades of one colour. */
const isColourful = (type: Pattern.Name) =>
  ["terrazzo", "memphis", "mosaic", "blobs", "nebula", "aurora", "pixels", "triangles"].includes(type)

export const patternOf = (type: Pattern.Name): Pattern.Pattern =>
  isColourful(type) ? { type, colors: "accents" } : { type }

export const patterns = Object.entries(Pattern.families).map(([family, names]) => ({
  family: labelOf(family),
  choices: choicesOf<Pattern.Name>(names, (type) => ({ pattern: patternOf(type) }))
}))

export const materials = choicesOf(Material.names, (material) => ({ material }))

export const eyes = choicesOf(
  Appearance.eyeStyles.filter((style) => style !== "image"),
  (style) => ({ eyes: { style } })
)
