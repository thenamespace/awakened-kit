import { layered, noiseFrom } from "../look/random.ts"
import { type Draw, fillDisc, overGrid } from "./shapes.ts"

const mono = "ui-monospace, SFMono-Regular, Menlo, monospace"

/** @internal */
export const digital: Record<"pixels" | "circuit" | "scanlines" | "matrix", Draw> = {
  pixels: (brush) => {
    const { color, context, random } = brush
    const side = 11 / brush.density
    const noise = noiseFrom(random)
    overGrid(brush, side, side, (x, y) => {
      const thick = layered(noise, x / 60 + 30, y / 60 + 30, 3)
      if (random() > thick * 1.25) return
      context.globalAlpha = 0.35 + random() * 0.65
      context.fillStyle = color(Math.floor(thick * 7))
      // A hair larger than its place, so turned pixels show no seams.
      context.fillRect(x, y, side + 0.3, side + 0.3)
    })
    context.globalAlpha = 1
  },
  circuit: (brush) => {
    const { color, context, random } = brush
    const gap = 13 / brush.density
    const turns = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const
    context.lineWidth = 1.5
    context.lineCap = "round"
    context.lineJoin = "round"
    const lines = Math.round((brush.reach / gap) ** 2 * 0.075)
    for (let i = 0; i < lines; i++) {
      let x = Math.round((random() * 2 - 1) * brush.reach / gap)
      let y = Math.round((random() * 2 - 1) * brush.reach / gap)
      let way = Math.floor(random() * 4) * 2
      const colour = color(i)
      context.strokeStyle = colour
      const start = [x * gap, y * gap] as const
      context.beginPath()
      context.moveTo(...start)
      for (let part = 0; part < 2 + random() * 4; part++) {
        const [dx, dy] = turns[(way + 8) % 8]!
        const length = 1 + Math.floor(random() * 5)
        x += dx * length
        y += dy * length
        context.lineTo(x * gap, y * gap)
        way += random() < 0.5 ? 1 : -1
      }
      context.stroke()
      for (const [cx, cy] of [start, [x * gap, y * gap] as const]) {
        fillDisc(context, cx, cy, 2.9, colour)
        context.globalCompositeOperation = "destination-out"
        fillDisc(context, cx, cy, 1.2, "#000")
        context.globalCompositeOperation = "source-over"
      }
    }
  },
  scanlines: ({ color, context, density, reach }) => {
    const gap = 4.4 / density
    for (let i = 0, y = -reach; y < reach; i++, y += gap) {
      context.fillStyle = color(i % 12 === 0 ? 1 : 0)
      context.fillRect(-reach, y, reach * 2, gap * 0.46)
    }
  },
  matrix: (brush) => {
    const { color, context, random, reach } = brush
    const size = 10 / brush.density
    const letters = "アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789"
    context.font = `600 ${size}px ${mono}`
    context.textAlign = "center"
    for (let x = -reach; x < reach; x += size * 0.95) {
      for (let y = -reach - random() * 120; y < reach;) {
        const length = 6 + Math.floor(random() * 16)
        for (let i = 0; i < length; i++, y += size) {
          context.globalAlpha = ((i + 1) / length) ** 1.6
          context.fillStyle = color(i === length - 1 ? 1 : 0)
          context.fillText(letters[Math.floor(random() * letters.length)] ?? "0", x, y)
        }
        y += size * (2 + random() * 8)
      }
    }
    context.globalAlpha = 1
  }
}
