import * as Appearance from "../../Appearance.ts"
import type * as Colors from "../../Colors.ts"
import type * as Light from "../../Light.ts"
import type * as Material from "../../Material.ts"
import type * as Pattern from "../../Pattern.ts"
import { presets } from "../../Preset.ts"
import type * as Share from "../../Share.ts"
import type * as Sound from "../../Sound.ts"
import { english, type Words } from "../../Words.ts"
import { clamp } from "./colour.ts"

type Full<A> = { readonly [Key in keyof A]-?: Exclude<A[Key], undefined> }

/** An appearance with every choice made. @internal */
export interface Resolved {
  readonly style: Appearance.Style
  readonly cutout: string | null
  readonly colors: Colors.Colors
  readonly patterns: ReadonlyArray<Pattern.Pattern>
  readonly material: Full<Material.Material>
  readonly print: Omit<Full<Appearance.Print>, "strip"> & { readonly strip: Full<Appearance.Strip> }
  readonly eyes: Full<Appearance.Eyes>
  readonly card: Full<Appearance.Card>
  readonly egg: Full<Appearance.Egg>
  readonly ice: Full<Appearance.Ice>
  /** What the back says, in the style that is shown. */
  readonly facts: ReadonlyArray<Appearance.Fact>
  readonly light: Full<Light.Light>
  readonly button: Full<Appearance.Button>
  readonly page: Full<Appearance.Page>
  readonly sound: Full<Sound.Sound>
  readonly share: Omit<Full<Share.Share>, "picture"> & { readonly picture: Full<Share.Picture> }
  readonly words: Words
}

const facts = ["name", "agent", "wallet", "nft"] as const

const defaults: Omit<Resolved, "colors" | "facts" | "words"> = {
  style: "card",
  cutout: null,
  patterns: [{ type: "rays" }],
  material: { type: "foil", shine: null, wrinkles: 1, emboss: 0, on: "all", shineMap: null, embossMap: null },
  print: {
    brand: "awakened",
    logo: null,
    title: "{nft}",
    subtitle: "{collection}",
    edition: null,
    align: "left",
    font: null,
    weight: 700,
    letters: "none",
    label: null,
    barcode: false,
    stickers: [],
    strip: { text: "Pull to open", color: null, ink: null },
    edge: "zigzag",
    wrap: null
  },
  eyes: { style: "visor", band: "#0d0d0f", eye: null, size: 1, image: null, awakeImage: null },
  card: {
    layout: "plate",
    holo: "rainbow",
    holoStrength: 1,
    corners: 0.4,
    border: null,
    paper: null,
    ink: null,
    pattern: true,
    back: null,
    isLifted: true,
    facts
  },
  egg: { wrap: null, inside: "#efe4d2", paper: "#fffaf0", ink: null, isLifted: true, facts },
  ice: { type: "clear", shape: "block", frost: 0.6, crystals: "ferns", facts },
  light: {
    field: "rays",
    screen: "dots",
    strength: 1,
    colors: null,
    particles: "foil",
    particleImage: null,
    amount: 1,
    speed: 1
  },
  button: { style: "bar", position: "bottom", theme: "dark" },
  page: { dim: 0.8, color: "#050507", image: null, blur: 0, font: null },
  sound: { isOn: true, volume: 1, voice: "token", cues: {} },
  share: {
    isOn: true,
    ways: ["x", "copy", "save", "link", "more"],
    post:
      "{{#if name}}I woke up my {{nft}}. Say hi to {{name}}.{{else}}I just woke up my {{nft}}. It is an agent now.{{/if}}",
    link: "{{page}}",
    via: null,
    hashtags: [],
    picture: {
      shape: "wide",
      background: "print",
      image: null,
      title: "{{title}} is awake.",
      text: "{{address}}",
      footer: "{{#if agent}}Agent #{{agent}}{{#if chain}} on {{chain}}{{/if}}{{/if}}"
    }
  }
}

/** The pattern of an egg unless somebody says otherwise. Rays are for a pack. */
const shell: Resolved["patterns"] = [{ type: "dots", scale: 2.3 }]

/** The settings of every style at once. In JSON they can all be there, and only those of its own style are used. */
interface Every {
  readonly print?: Appearance.Print | undefined
  readonly card?: Appearance.Card | undefined
  readonly egg?: Appearance.Egg | undefined
  readonly ice?: Appearance.Ice | undefined
  readonly pattern?: Appearance.Printed["pattern"]
  readonly material?: Appearance.Printed["material"]
}

/** What is set in `over` on top of `under`. An `undefined` counts as not set. */
const merge = <A extends object>(under: A, ...over: ReadonlyArray<object | undefined>): A => {
  const isSet = ([, value]: readonly [string, unknown]) => value !== undefined

  return Object.assign({}, under, ...over.map((part) => Object.fromEntries(Object.entries(part ?? {}).filter(isSet))))
}

const materialOf = (material: Appearance.Printed["material"]) =>
  typeof material === "string" ? { type: material } : material

const isLayers = (
  pattern: Pattern.Pattern | ReadonlyArray<Pattern.Pattern>
): pattern is ReadonlyArray<Pattern.Pattern> => Array.isArray(pattern)

/**
 * Fills in an appearance from its preset and the default look. A site's own choices win.
 *
 * @internal
 */
export const resolve = (appearance: Appearance.Appearance, designed?: Appearance.Appearance): Resolved => {
  const name = appearance.preset ?? "classic"
  const preset: Appearance.Appearance = designed ?? (name === "auto" ? undefined : presets[name]) ?? presets.classic
  // The settings of the other styles stay as they are: they can be there in JSON, and do nothing.
  const own: Every = appearance
  const base: Every = preset
  const pattern = own.pattern === undefined ? base.pattern : own.pattern
  const print = merge(defaults.print, base.print, own.print)
  // As JSON it can be anything, and an unknown preset is the default one too.
  const style = Appearance.styles.find((one) => one === appearance.style) ?? defaults.style
  const egg = merge(defaults.egg, base.egg, own.egg)
  const card = merge(defaults.card, base.card, own.card)
  const ice = merge(defaults.ice, base.ice, own.ice)
  // A site's own foil is one decision: the preset's text and accent colours were chosen for another one.
  const under = appearance.colors?.foil ? { mood: preset.colors?.mood } : preset.colors
  const light = merge(defaults.light, preset.light, appearance.light)
  const ownsMaterial = materialOf(own.material)

  return {
    style,
    cutout: appearance.cutout ?? null,
    colors: merge<Colors.Colors>({}, under, appearance.colors),
    patterns: pattern === undefined
      ? style === "egg" ? shell : defaults.patterns
      : pattern === null
      ? []
      : isLayers(pattern)
      ? pattern
      : [pattern],
    material: merge(
      defaults.material,
      // The settings of the preset's material belong to that material.
      ownsMaterial?.type === undefined ? materialOf(base.material) : undefined,
      ownsMaterial
    ),
    print: { ...print, strip: merge(defaults.print.strip, base.print?.strip, own.print?.strip) },
    eyes: merge(defaults.eyes, preset.eyes, appearance.eyes),
    card,
    egg,
    ice: { ...ice, frost: clamp(ice.frost) },
    facts: { card, egg, ice }[style].facts,
    light: { ...light, speed: clamp(light.speed, 0.25, 4) },
    button: merge(defaults.button, preset.button, appearance.button),
    page: merge(defaults.page, preset.page, appearance.page),
    sound: merge(defaults.sound, preset.sound, appearance.sound),
    share: {
      ...merge(defaults.share, preset.share, appearance.share),
      picture: merge(defaults.share.picture, preset.share?.picture, appearance.share?.picture)
    },
    words: merge(english, preset.words, appearance.words)
  }
}
