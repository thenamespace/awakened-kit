import { type Draw, overGrid } from "./shapes.ts"

const repeat = (text: string, size: number, weight: number): Draw => (brush) => {
  const { color, context } = brush
  context.font = `${weight} ${size}px "Awakened Sans", sans-serif`
  context.textBaseline = "middle"
  context.textAlign = "left"
  const wide = context.measureText(text).width + size * 0.7
  overGrid(brush, wide, size * 1.35 / brush.density, (x, y, _, row) => {
    context.fillStyle = color(Math.abs(row))
    context.fillText(text, x + (row * wide * 0.37) % wide, y)
  })
}

/** @internal */
export const lettering: Record<"names" | "numbers" | "logos", Draw> = {
  names: (brush) => repeat(brush.title, 21, 700)(brush),
  numbers: (brush) => repeat(brush.number, 44, 700)(brush),
  logos: (brush) => {
    const { context, logo, picture } = brush
    const gap = 58 / brush.density
    const source = logo ?? picture
    const [w, h] = logo === null ? [1, 1] : [logo.naturalWidth || 1, logo.naturalHeight || 1]
    const k = (gap * 0.52) / Math.max(w, h)
    overGrid(brush, gap, gap, (x, y, _, row) => {
      const at = x + (row % 2 === 0 ? 0 : gap / 2)
      if (logo !== null) {
        context.drawImage(source, at - (w * k) / 2, y - (h * k) / 2, w * k, h * k)
        return
      }
      // Without a logo it is the NFT's picture, as a round stamp.
      context.save()
      context.beginPath()
      context.arc(at, y, gap * 0.29, 0, Math.PI * 2)
      context.clip()
      context.drawImage(source, at - gap * 0.29, y - gap * 0.29, gap * 0.58, gap * 0.58)
      context.restore()
    })
  }
}
