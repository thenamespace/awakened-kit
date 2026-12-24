import { layered, noiseFrom } from "../look/random.ts"
import { type Draw, fillDisc, paintField } from "./shapes.ts"

/** @internal */
export const space: Record<"stars" | "nebula" | "aurora" | "orbits" | "constellation", Draw> = {
  stars: ({ color, context, density, random, reach }) => {
    const count = Math.round((reach / 22) ** 2 * 3 * density)
    for (let i = 0; i < count; i++) {
      const [x, y] = [(random() * 2 - 1) * reach, (random() * 2 - 1) * reach]
      const size = random() ** 5
      context.globalAlpha = 0.35 + random() * 0.65
      if (size < 0.34) {
        fillDisc(context, x, y, 0.5 + size * 3, color(i))
        continue
      }
      // The large ones have four points.
      const r = 3 + size * 9
      context.fillStyle = color(i)
      context.beginPath()
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2
        const far = k % 2 === 0 ? r : r * 0.2
        context.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far)
      }
      context.fill()
    }
    context.globalAlpha = 1
  },
  nebula: (brush) => {
    const noise = noiseFrom(brush.random)
    paintField(brush, 260, (x, y) => {
      const [u, v] = [x / 120 * brush.density + 50, y / 120 * brush.density + 50]
      const bend = layered(noise, u + 5, v + 9, 3)
      const cloud = layered(noise, u + bend * 1.9, v + bend * 2.3, 5)
      const other = layered(noise, u * 0.8 + 21, v * 0.8 + 33, 3)

      return [other > 0.5 ? 0 : 1, Math.max(0, cloud - 0.38) * 4.4 * (0.35 + Math.abs(other - 0.5) * 3)]
    })
  },
  aurora: (brush) => {
    const noise = noiseFrom(brush.random)
    paintField(brush, 260, (x, y) => {
      const curtain = layered(noise, x / 34 * brush.density + 40, y / 420 + 7, 3)
      const edge = -40 + (layered(noise, x / 90 + 11, 3, 2) - 0.5) * 220
      // Two curtains: sharp at the foot, and long threads up from it.
      const hang = (foot: number) => y > foot ? Math.exp(-(y - foot) / 14) : Math.exp((y - foot) / 95)
      const [back, front] = [hang(edge + 150), hang(edge)]

      return [front > back ? 0 : 1, Math.max(front, back) * (0.2 + curtain ** 2 * 3.4)]
    })
  },
  orbits: ({ color, context, density, random, reach }) => {
    const rings = Math.round(9 * density)
    for (let ring = 1; ring <= rings; ring++) {
      const r = (ring / rings) ** 0.9 * Math.min(reach, 300)
      context.strokeStyle = color(ring)
      context.lineWidth = 0.9
      if (ring % 3 === 0) context.setLineDash([2, 5])
      context.beginPath()
      context.arc(0, 0, r, 0, Math.PI * 2)
      context.stroke()
      context.setLineDash([])
      const planets = 1 + Math.floor(random() * 2)
      for (let i = 0; i < planets; i++) {
        const a = random() * Math.PI * 2
        const size = 3 + random() * 9
        const [x, y] = [Math.cos(a) * r, Math.sin(a) * r]
        fillDisc(context, x, y, size, color(ring + i))
        if (size < 8) continue
        context.beginPath()
        context.ellipse(x, y, size * 1.8, size * 0.5, -0.4, 0, Math.PI * 2)
        context.stroke()
      }
    }
  },
  constellation: ({ color, context, density, random, reach }) => {
    const count = Math.round((reach / 36) ** 2 * 3.4 * density)
    const stars = Array.from(
      { length: count },
      () => [(random() * 2 - 1) * reach, (random() * 2 - 1) * reach, 1 + random() ** 3 * 3.4] as const
    )
    context.lineWidth = 0.8
    context.strokeStyle = color(1)
    context.beginPath()
    for (const [x, y] of stars) {
      const near = stars
        .map(([u, v]) => ({ u, v, far: Math.hypot(u - x, v - y) }))
        .filter(({ far }) => far > 0 && far < 62)
        .sort((a, b) => a.far - b.far)
        .slice(0, 2)
      for (const { u, v } of near) {
        context.moveTo(x, y)
        context.lineTo(u, v)
      }
    }
    context.stroke()
    for (const [i, [x, y, r]] of stars.entries()) fillDisc(context, x, y, r, color(i % 3 === 0 ? 2 : 0))
  }
}
