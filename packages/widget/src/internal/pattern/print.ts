import { type Draw, fillDisc, fillPolygon, overGrid } from "./shapes.ts"

/** @internal */
export const print: Record<"halftone" | "burst" | "riso" | "guilloche", Draw> = {
  halftone: (brush) => {
    const gap = 9.5 / brush.density
    const lean = brush.random() * 0.9 - 0.45
    overGrid(brush, gap, gap / 2, (x, y, _, row) => {
      const at = x + (row % 2 === 0 ? 0 : gap / 2)
      const tone = Math.min(1, Math.max(0, (y + at * lean) / 330 + 0.36))
      if (tone > 0.02) fillDisc(brush.context, at, y, gap * 0.52 * Math.sqrt(tone), brush.color(0))
    })
  },
  burst: ({ color, context, density, random, reach }) => {
    const spikes = Math.max(6, Math.round(15 * density))
    const star = (r: number, jag: number) =>
      Array.from({ length: spikes * 2 }, (_, i) => {
        const a = (i / (spikes * 2)) * Math.PI * 2
        const far = i % 2 === 0 ? r * (0.9 + random() * 0.45) : r * jag

        return [Math.cos(a) * far, Math.sin(a) * far * 0.8] as const
      })
    fillPolygon(context, star(Math.min(reach, 190), 0.62), color(0))
    fillPolygon(context, star(Math.min(reach, 138), 0.64), color(1))
  },
  riso: (brush) => {
    const { color, context, random } = brush
    context.globalCompositeOperation = "multiply"
    for (let i = 0; i < Math.round(5 * brush.density); i++) {
      const [x, y, r] = [random() * 260 - 130, random() * 360 - 170, 48 + random() * 62]
      context.save()
      context.beginPath()
      context.arc(x, y, r, 0, Math.PI * 2)
      context.clip()
      // Every other shape is a screen of dots, and the ink never lands quite in place.
      if (i % 2 === 0) {
        context.fillStyle = color(i)
        context.fillRect(x - r, y - r, r * 2, r * 2)
      } else {
        for (let v = -r; v < r; v += 5) for (let u = -r; u < r; u += 5) fillDisc(context, x + u, y + v, 1.7, color(i))
      }
      context.restore()
      context.globalAlpha = 0.5
      context.strokeStyle = color(i + 1)
      context.lineWidth = 1.2
      context.beginPath()
      context.arc(x + 3, y + 2, r, 0, Math.PI * 2)
      context.stroke()
      context.globalAlpha = 1
    }
    context.globalCompositeOperation = "source-over"
  },
  guilloche: ({ color, context, density, random, reach }) => {
    const petals = 8 + Math.floor(random() * 9)
    context.lineWidth = 0.8
    // Two sets of the same wavy rings, turned against each other, as on a banknote.
    const rings = Math.round(34 * density)
    for (let ring = 2; ring <= rings * 2; ring++) {
      const r = (Math.ceil(ring / 2) / rings) * Math.min(reach, 300)
      const lean = ring % 2 === 0 ? 1 : -1
      context.strokeStyle = color(ring % 2)
      context.beginPath()
      for (let i = 0; i <= 420; i++) {
        const a = (i / 420) * Math.PI * 2
        const wave = r + 13 * Math.sin(a * petals + lean * r * 0.018)
        context.lineTo(Math.cos(a) * wave, Math.sin(a) * wave)
      }
      context.stroke()
    }
  }
}
