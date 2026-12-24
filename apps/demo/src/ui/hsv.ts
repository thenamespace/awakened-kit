/** Hue in degrees, and how full and how bright from 0 to 1. */
export interface Hsv {
  readonly h: number
  readonly s: number
  readonly v: number
}

/** `#rrggbb` for any colour that CSS knows. */
export const hexOf = (css: string): string => {
  const context = document.createElement("canvas").getContext("2d")
  if (context === null) return "#808080"
  context.fillStyle = "#808080"
  context.fillStyle = css
  const { fillStyle } = context

  return typeof fillStyle === "string" && fillStyle.startsWith("#") ? fillStyle : "#808080"
}

export const toHsv = (hex: string): Hsv => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
  const v = Math.max(r, g, b)
  const spread = v - Math.min(r, g, b)
  const turn = spread === 0
    ? 0
    : v === r
    ? ((g - b) / spread + 6) % 6
    : v === g
    ? (b - r) / spread + 2
    : (r - g) / spread + 4

  return { h: turn * 60, s: v === 0 ? 0 : spread / v, v }
}

export const fromHsv = ({ h, s, v }: Hsv): string => {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6
    const value = v - v * s * Math.max(0, Math.min(k, 4 - k, 1))

    return Math.round(value * 255).toString(16).padStart(2, "0")
  }

  return `#${channel(5)}${channel(3)}${channel(1)}`
}
