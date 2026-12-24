import { Appearance, Colors, Material, Pattern, Preset } from "@awakened-fun/widget"

import type { PackChoice } from "../controls/PackGrid.tsx"

export const labelOf = (name: string): string => {
  const words = name.replaceAll("-", " ")

  return words.charAt(0).toUpperCase() + words.slice(1)
}

const choicesOf = <A extends string>(
  names: ReadonlyArray<A>,
  appearanceOf: (name: A) => Appearance.Appearance
): ReadonlyArray<PackChoice & { readonly key: A }> =>
  names.map((name) => ({ key: name, label: labelOf(name), appearance: appearanceOf(name) }))

export const presets = choicesOf(Preset.names, (preset) => ({ preset }))

/** These look flat in shades of one colour. */
const isColourful = (type: Pattern.Name) =>
  ["terrazzo", "memphis", "mosaic", "blobs", "nebula", "aurora", "glitch", "pixels", "triangles"].includes(type)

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

export const moods = choicesOf(Colors.moods, (mood) => ({ colors: { mood } }))

export const origins = choicesOf(Colors.origins, (from) => ({ colors: { from } }))
