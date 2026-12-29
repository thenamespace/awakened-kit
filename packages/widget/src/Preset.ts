/**
 * Whole looks, ready to use. Each is a plain `Appearance`, so a site can start from one and change what it likes.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { CardAppearance, IceAppearance } from "./Appearance.ts"

/**
 * The names of all presets.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const names = [
  "classic",
  "holo",
  "comic",
  "pixel",
  "minimal",
  "luxury",
  "space",
  "candy",
  "neon",
  "retro",
  "nature",
  "kraft",
  "terminal",
  "sakura",
  "blueprint",
  "gallery"
] as const

/**
 * The name of a preset.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Name = typeof names[number]

/**
 * Every preset by its name.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const presets: Readonly<Record<Name, Omit<CardAppearance, "preset" | "style"> & Pick<IceAppearance, "ice">>> = {
  /** Foil in the NFT's own colour, with rays. */
  classic: {},
  /** A rainbow that moves with the pack. */
  holo: {
    colors: { from: "nft-gradient", mood: "vivid", ink: "#0d0d0f" },
    pattern: { type: "triangles", strength: 0.8, vary: 1 },
    material: { type: "holographic" },
    card: { holo: "cracked", holoStrength: 1.4 },
    ice: { crystals: "stars" },
    light: { field: "aurora", particles: "sparks", amount: 1.4 }
  },
  /** A comic book: a bang, printed dots and thick letters. */
  comic: {
    colors: { mood: "vivid", ink: "#0d0d0f" },
    pattern: [{ type: "burst", colors: ["#ffd400", "#ffffff"] }, { type: "halftone", colors: ["rgb(0 0 0 / 0.26)"] }],
    material: { type: "gloss" },
    print: {
      letters: "upper",
      label: "plate",
      stickers: [{
        text: "NEW!",
        shape: "burst",
        x: 0.8,
        y: 0.68,
        size: 0.27,
        angle: 12,
        color: "#ff2e4d",
        ink: "#ffffff"
      }]
    },
    card: { layout: "frame", holo: "none", border: "#0d0d0f", paper: "#ffd400", ink: "#0d0d0f", corners: 0.2 },
    ice: { type: "tinted", shape: "chunk" },
    light: { field: "rays", particles: "confetti", amount: 1.5 }
  },
  /** Big pixels, from the pattern to the light. */
  pixel: {
    colors: { mood: "vivid" },
    pattern: { type: "pixels", colors: "accents", strength: 0.75 },
    material: { type: "satin", wrinkles: 0.5 },
    print: {
      font: "ui-monospace, SFMono-Regular, Menlo, monospace",
      letters: "upper",
      label: "band",
      edge: "straight"
    },
    eyes: { style: "pixel" },
    card: { layout: "frame", corners: 0, holo: "none" },
    ice: { crystals: "plain" },
    light: { field: "rings", screen: "pixels", particles: "pixels", amount: 1.4 }
  },
  /** One colour and a small text. */
  minimal: {
    colors: { mood: "pastel" },
    pattern: null,
    material: { type: "matte", wrinkles: 0.6 },
    print: { brand: null, weight: 500, edge: "straight" },
    eyes: { style: "bare", size: 0.8 },
    card: { holo: "none", corners: 0.25 },
    ice: { crystals: "plain", frost: 0.4 },
    light: { field: "glow", screen: "smooth", particles: "none", strength: 0.8 }
  },
  /** Gold on black, like a banknote. */
  luxury: {
    colors: {
      foil: ["#17150f", "#050505"],
      ink: "#e9c877",
      accents: ["#e9c877", "#8d6b2a", "#fff1c9"],
      light: "#ffd98a"
    },
    pattern: { type: "guilloche", colors: ["#d9b25c"], strength: 0.55 },
    material: { type: "matte", on: "print", wrinkles: 0.5 },
    print: {
      align: "center",
      weight: 500,
      edition: "{id}",
      strip: { color: "#d9b25c", ink: "#17150f" },
      edge: "straight"
    },
    eyes: { band: "#d9b25c", eye: "#17150f" },
    card: { layout: "frame", border: "#d9b25c", paper: "#12100b", ink: "#e9c877", holo: "sparkle", corners: 0.15 },
    ice: { type: "black" },
    light: { field: "glow", particles: "sparks", colors: ["#d9b25c", "#fff1c9"], amount: 1.3 }
  },
  /** A night sky. */
  space: {
    colors: { mood: "dark", from: "nft-gradient" },
    pattern: [{ type: "nebula", colors: "accents", strength: 0.6 }, { type: "stars", colors: ["#ffffff"] }],
    material: { type: "pearl" },
    card: { holo: "cosmos", holoStrength: 1.5, layout: "full" },
    ice: { type: "black", crystals: "stars" },
    light: { field: "stars", particles: "stars", amount: 1.4 }
  },
  /** Soft colours and sweets. */
  candy: {
    colors: { mood: "pastel", from: "nft-gradient", accents: ["#ff8fc7", "#8fd8ff", "#fff3a1"] },
    pattern: { type: ["dots", "stripes", "scales"], colors: "accents", angle: 24, strength: 0.85 },
    material: { type: "gloss" },
    print: { label: "plate", edge: "wave" },
    eyes: { style: "goggles", band: "#ffffff", eye: "#ff5fa8" },
    card: { corners: 0.9, holo: "stripes" },
    ice: { type: "tinted", crystals: "stars" },
    light: { field: "rings", particles: "hearts", colors: ["#ff8fc7", "#fff3a1"], amount: 1.2 }
  },
  /** Bright lines in the dark. */
  neon: {
    colors: {
      foil: ["#170b2e", "#07040f"],
      ink: "#f4eeff",
      accents: ["#ff2bd6", "#21e6ff", "#b6ff3b"],
      light: "#21e6ff"
    },
    pattern: { type: ["hexagons", "triangles", "circuit", "waves"], colors: "accents", strength: 0.95, vary: 0.6 },
    material: { type: "glow" },
    print: { label: "plate", strip: { color: "#ff2bd6", ink: "#ffffff" } },
    eyes: { band: "#21e6ff", eye: "#07040f" },
    card: { layout: "full", holo: "stripes", border: "#21e6ff" },
    ice: { type: "black", crystals: "plain" },
    light: { field: "lightning", screen: "lines", colors: ["#ff2bd6", "#21e6ff"], particles: "sparks", amount: 1.4 }
  },
  /** Warm stripes from the seventies. */
  retro: {
    colors: { foil: "#f3e3c3", ink: "#3a2418", accents: ["#d9542b", "#e99a2c", "#2f7f79"], light: "#ffcf87" },
    pattern: { type: ["waves", "stripes", "rays", "scales"], colors: "accents", scale: 1.3, vary: 0.4 },
    material: { type: "paper" },
    print: { label: "band", strip: { color: "#3a2418", ink: "#f3e3c3" } },
    eyes: { band: "#3a2418", eye: "#f3e3c3" },
    card: { layout: "frame", paper: "#f3e3c3", ink: "#3a2418", holo: "none", corners: 0.3 },
    ice: { type: "tinted" },
    light: { field: "rays", particles: "confetti", colors: ["#d9542b", "#ffcf87"] }
  },
  /** Leaves and paper. */
  nature: {
    colors: {
      foil: ["#2f5d43", "#1d3c2f"],
      ink: "#f1f0dc",
      accents: ["#5f9465", "#a9c46c", "#dfe6b3"],
      light: "#e8f7a8"
    },
    pattern: { type: "leaves", colors: "accents", vary: 0.5 },
    material: { type: "matte" },
    print: { label: "plate" },
    eyes: { band: "#f1f0dc", eye: "#1d3c2f" },
    card: { holo: "none", corners: 0.5 },
    ice: { shape: "chunk" },
    light: { field: "smoke", particles: "petals", colors: ["#a9c46c", "#e8f7a8"], screen: "smooth" }
  },
  /** Brown paper and a stamp. */
  kraft: {
    colors: { foil: "#c69c6d", ink: "#2b1c10", accents: ["#2b1c10"], light: "#ffe2b8" },
    pattern: { type: "names", colors: ["#2b1c10"], angle: -18, strength: 0.16 },
    material: { type: "paper", wrinkles: 1.5 },
    print: { barcode: true, letters: "upper", strip: { color: "#2b1c10", ink: "#e9c9a0" }, edge: "straight" },
    eyes: { band: "#2b1c10", eye: "#e9c9a0" },
    card: { layout: "frame", paper: "#c69c6d", ink: "#2b1c10", holo: "none", corners: 0.1 },
    ice: { type: "cloudy", shape: "chunk" },
    light: { field: "smoke", particles: "foil", colors: ["#c69c6d", "#ffe2b8"] }
  },
  /** Green letters on a black screen. */
  terminal: {
    colors: { foil: "#07110b", ink: "#4dff91", accents: ["#4dff91", "#1c7a43"], light: "#4dff91" },
    pattern: [{ type: "matrix", colors: ["#2fbf6b"], strength: 0.55 }, {
      type: "scanlines",
      colors: ["rgb(0 0 0 / 0.5)"]
    }],
    material: { type: "gloss", wrinkles: 0.5 },
    print: {
      font: "ui-monospace, SFMono-Regular, Menlo, monospace",
      brand: "> awakened",
      letters: "lower",
      label: "plate",
      strip: { color: "#4dff91", ink: "#07110b", text: "run open" },
      edge: "straight"
    },
    eyes: { style: "pixel", band: "#4dff91", eye: "#07110b" },
    card: {
      layout: "frame",
      paper: "#07110b",
      ink: "#4dff91",
      border: "#1c7a43",
      holo: "stripes",
      holoStrength: 0.4,
      corners: 0.05
    },
    ice: { type: "black", crystals: "plain", frost: 0.4 },
    light: { field: "rings", screen: "lines", particles: "pixels", colors: ["#1c7a43", "#4dff91"] }
  },
  /** Petals on a pale sky. */
  sakura: {
    colors: {
      foil: ["#ffe3ec", "#ffc2d6"],
      ink: "#7a2443",
      accents: ["#ff9dbd", "#ffffff", "#f06a98"],
      light: "#ffd1e0"
    },
    pattern: { type: "scales", colors: ["#ffffff", "#ff9dbd"], strength: 0.5 },
    material: { type: "pearl", shine: 0.6 },
    print: { align: "center", strip: { color: "#f06a98", ink: "#ffffff" }, edge: "wave" },
    eyes: { style: "bare", eye: "#7a2443" },
    card: { holo: "rainbow", holoStrength: 0.8, corners: 0.7 },
    ice: { type: "tinted" },
    light: { field: "glow", particles: "petals", colors: ["#ff9dbd", "#ffe3ec"], amount: 1.8 }
  },
  /** A technical drawing. */
  blueprint: {
    colors: { foil: "#12449c", ink: "#eaf2ff", accents: ["#cfe0ff"], light: "#a9c8ff" },
    pattern: [{ type: "grid", colors: ["rgb(234 242 255 / 0.3)"] }, { type: "art-outline", colors: ["#eaf2ff"] }],
    material: { type: "matte" },
    print: {
      font: "ui-monospace, SFMono-Regular, Menlo, monospace",
      weight: 500,
      edition: "FIG. {id}",
      label: "plate",
      edge: "straight"
    },
    eyes: { style: "none" },
    card: { layout: "frame", holo: "none", border: "#eaf2ff", corners: 0 },
    ice: { type: "tinted" },
    light: { field: "rays", screen: "crosses", colors: ["#5d8df0", "#eaf2ff"], particles: "none" }
  },
  /** The NFT's own picture all over the pack. */
  gallery: {
    pattern: { type: "art-crop", strength: 1 },
    material: { type: "gloss" },
    print: { label: "band", brand: null },
    eyes: { style: "none" },
    card: { layout: "full", holo: "sparkle" },
    ice: { frost: 0.2 },
    light: { field: "glow", screen: "smooth" }
  }
}
