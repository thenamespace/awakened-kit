import { makeCanvas } from "./canvas.ts"

/** Each channel from 0 to 1. @internal */
export type Rgb = readonly [red: number, green: number, blue: number]

/** A colour in OKLCH, where lightness means the same thing at every hue. @internal */
export interface Lch {
  readonly l: number
  readonly c: number
  /** Radians. */
  readonly h: number
}

/** Between a channel as a file has it and the light it gives. @internal */
export const toLinear = (v: number) => (v <= 0.040_45 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
/** @internal */
export const toGamma = (v: number) => (v <= 0.003_130_8 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)

/** @internal */
export const clamp = (value: number, low = 0, high = 1): number => Math.min(high, Math.max(low, value))

/** @internal */
export const toLch = ([red, green, blue]: Rgb): Lch => {
  const [r, g, b] = [toLinear(red), toLinear(green), toLinear(blue)]
  const l = Math.cbrt(0.412_221_470_8 * r + 0.536_332_536_3 * g + 0.051_445_992_9 * b)
  const m = Math.cbrt(0.211_903_498_2 * r + 0.680_699_545_1 * g + 0.107_396_956_6 * b)
  const s = Math.cbrt(0.088_302_461_9 * r + 0.281_718_837_6 * g + 0.629_978_700_5 * b)
  const A = 1.977_998_495_1 * l - 2.428_592_205 * m + 0.450_593_709_9 * s
  const B = 0.025_904_037_1 * l + 0.782_771_766_2 * m - 0.808_675_766 * s

  return {
    l: 0.210_454_255_3 * l + 0.793_617_785 * m - 0.004_072_046_8 * s,
    c: Math.hypot(A, B),
    h: Math.atan2(B, A)
  }
}

/** Back to sRGB. Chroma gives way until the colour fits the screen. @internal */
export const fromLch = ({ c, h, l: light }: Lch): Rgb => {
  for (let chroma = c;; chroma -= 0.004) {
    const A = Math.max(0, chroma) * Math.cos(h)
    const B = Math.max(0, chroma) * Math.sin(h)
    const l = (light + 0.396_337_777_4 * A + 0.215_803_757_3 * B) ** 3
    const m = (light - 0.105_561_345_8 * A - 0.063_854_172_8 * B) ** 3
    const s = (light - 0.089_484_177_5 * A - 1.291_485_548 * B) ** 3
    const rgb = [
      4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s,
      -1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s,
      -0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s
    ]
    if (chroma <= 0 || rgb.every((v) => v >= -0.001 && v <= 1.001)) {
      const [r = 0, g = 0, b = 0] = rgb.map((v) => toGamma(clamp(v)))

      return [r, g, b]
    }
  }
}

/** @internal */
export const toHex = (rgb: Rgb): string =>
  `#${rgb.map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, "0")).join("")}`

/** @internal */
export const toRgb = (hex: string): Rgb => {
  const n = Number.parseInt(hex.slice(1), 16)

  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** How much light each channel gives, for a shader that adds light up. @internal */
export const toLight = (hex: string): Rgb => {
  const [r, g, b] = toRgb(hex)

  return [toLinear(r), toLinear(g), toLinear(b)]
}

/** @internal */
export const hexOf = (lch: Lch): string => toHex(fromLch(lch))

/** @internal */
export const lchOf = (hex: string): Lch => toLch(toRgb(hex))

const parsed = new Map<string, readonly [number, number, number, number]>()
let reader: CanvasRenderingContext2D | null = null

/** Any CSS colour as its four bytes, read by the browser itself. One it does not know is a mid grey. @internal */
export const bytesOf = (css: string): readonly [number, number, number, number] => {
  const known = parsed.get(css)
  if (known !== undefined) return known
  reader ??= makeCanvas(1, 1, { willReadFrequently: true }).context
  reader.clearRect(0, 0, 1, 1)
  reader.fillStyle = "#808080"
  reader.fillStyle = css
  reader.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0, a = 255] = reader.getImageData(0, 0, 1, 1).data
  parsed.set(css, [r, g, b, a])

  return [r, g, b, a]
}

/** Any CSS colour as `#rrggbb`. @internal */
export const cssToHex = (css: string): string => {
  const [r, g, b] = bytesOf(css)

  return toHex([r / 255, g / 255, b / 255])
}

/** Whether dark text reads better on it than light text. @internal */
export const isLight = (hex: string): boolean => lchOf(hex).l > 0.64

/** A colour that lets some of what is under it through. `alpha` runs from 0 to 1. @internal */
export const alphaOf = (css: string, alpha: number): string =>
  `${cssToHex(css)}${Math.round(clamp(alpha) * 255).toString(16).padStart(2, "0")}`
