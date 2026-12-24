import { layered, noiseFrom } from "../look/random.ts"
import { type Draw, overGrid, paintField } from "./shapes.ts"

const step = (low: number, high: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)))

  return t * t * (3 - 2 * t)
}

/** @internal */
export const organic: Record<"waves" | "blobs" | "marble" | "contours" | "smoke" | "camo" | "leaves", Draw> = {
  waves: ({ color, context, density, random, reach }) => {
    const gap = 26 / density
    const length = 60 + random() * 40
    const height = 9 + random() * 9
    for (let i = 0, y = -reach; y < reach + gap * 2; i++, y += gap) {
      context.fillStyle = color(i)
      context.beginPath()
      const crest = (x: number, from: number) => from + Math.sin(x / length * Math.PI * 2 + i * 0.35) * height
      for (let x = -reach; x <= reach; x += 4) context.lineTo(x, crest(x, y))
      for (let x = reach; x >= -reach; x -= 4) context.lineTo(x, crest(x, y + gap * 0.5))
      context.fill()
    }
  },
  blobs: (brush) => {
    const { color, context, random } = brush
    const gap = 74 / Math.sqrt(brush.density)
    overGrid(brush, gap, gap, (gx, gy) => {
      const [x, y] = [gx + (random() - 0.5) * gap, gy + (random() - 0.5) * gap]
      const r = gap * (0.2 + random() * 0.3)
      const points = Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2
        const far = r * (0.75 + random() * 0.5)

        return [x + Math.cos(a) * far, y + Math.sin(a) * far] as const
      })
      context.fillStyle = color(Math.floor(random() * 9))
      context.beginPath()
      for (let i = 0; i < points.length; i++) {
        const [here = [0, 0], next = [0, 0]] = [points[i], points[(i + 1) % points.length]]
        const middle = [(here[0] + next[0]) / 2, (here[1] + next[1]) / 2] as const
        if (i === 0) context.moveTo(...middle)
        else context.quadraticCurveTo(here[0], here[1], ...middle)
      }
      const [first = [0, 0], second = [0, 0]] = points
      context.quadraticCurveTo(first[0], first[1], (first[0] + second[0]) / 2, (first[1] + second[1]) / 2)
      context.fill()
    })
  },
  marble: (brush) => {
    const noise = noiseFrom(brush.random)
    const lean = brush.random() * 2 - 1
    paintField(brush, 420, (x, y) => {
      const bent = layered(noise, x / 70 + 40, y / 70 + 40, 5) * 9
      const vein = 1 - Math.abs(Math.sin((x * lean + y) / 46 * brush.density + bent))
      const cloud = layered(noise, x / 120 + 9, y / 120 + 3, 3)

      return vein > 0.82 ? [0, step(0.82, 1, vein) * 1.6] : [1, step(0.42, 0.9, cloud) * 1.1]
    })
  },
  contours: ({ color, context, density, random, reach }) => {
    const noise = noiseFrom(random)
    const cells = 120
    const side = (reach * 2) / cells
    const heights = Array.from(
      { length: (cells + 1) ** 2 },
      (_, i) => layered(noise, (i % (cells + 1)) * side / 95 + 20, Math.floor(i / (cells + 1)) * side / 95 + 20, 2)
    )
    const at = (i: number, j: number) => heights[j * (cells + 1) + i] ?? 0
    const levels = Math.round(16 * density)
    for (let level = 1; level < levels; level++) {
      const height = 0.12 + (level / levels) * 0.76
      context.strokeStyle = color(level % 4 === 0 ? 2 : 0)
      context.lineWidth = level % 4 === 0 ? 1.5 : 0.8
      context.beginPath()
      for (let j = 0; j < cells; j++) {
        for (let i = 0; i < cells; i++) {
          // Where the line crosses each side of this square: two sides make one piece of it.
          const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const
          const crossings: Array<readonly [number, number]> = []
          for (let k = 0; k < 4; k++) {
            const [a = [0, 0], b = [0, 0]] = [corners[k], corners[(k + 1) % 4]]
            const [low, high] = [at(...a), at(...b)]
            if (low < height === high < height) continue
            const t = (height - low) / (high - low)
            crossings.push([(a[0] + (b[0] - a[0]) * t) * side - reach, (a[1] + (b[1] - a[1]) * t) * side - reach])
          }
          for (let k = 0; k + 1 < crossings.length; k += 2) {
            context.moveTo(...crossings[k]!)
            context.lineTo(...crossings[k + 1]!)
          }
        }
      }
      context.stroke()
    }
  },
  smoke: (brush) => {
    const noise = noiseFrom(brush.random)
    paintField(brush, 300, (x, y) => {
      const [u, v] = [x / 110 * brush.density + 40, y / 110 * brush.density + 40]
      const bend = layered(noise, u, v, 3)
      const thick = layered(noise, u + bend * 2.6, v + bend * 1.7, 5)

      return [thick > 0.53 ? 0 : 1, step(0.4, 0.62, thick) * 1.8]
    })
  },
  camo: (brush) => {
    const noise = noiseFrom(brush.random)
    paintField(brush, 640, (x, y) => {
      const [u, v] = [x / 46 * brush.density + 60, y / 46 * brush.density + 60]
      if (layered(noise, u, v, 2) > 0.56) return [0, 1]
      if (layered(noise, u + 31, v + 12, 2) > 0.58) return [1, 1]

      return [2, layered(noise, u + 7, v + 52, 2) > 0.6 ? 1 : 0]
    })
  },
  leaves: (brush) => {
    const { color, context, random } = brush
    const gap = 44 / brush.density
    overGrid(brush, gap, gap, (gx, gy) => {
      context.save()
      context.translate(gx + (random() - 0.5) * gap, gy + (random() - 0.5) * gap)
      context.rotate(random() * Math.PI * 2)
      const long = 19 + random() * 20
      const wide = long * (0.28 + random() * 0.16)
      context.fillStyle = color(Math.floor(random() * 9))
      context.beginPath()
      context.moveTo(-long, 0)
      context.quadraticCurveTo(0, -wide * 2, long, 0)
      context.quadraticCurveTo(0, wide * 2, -long, 0)
      context.fill()
      // The veins are cut out, so they show whatever is under the leaf.
      context.globalCompositeOperation = "destination-out"
      context.lineWidth = 0.9
      context.beginPath()
      context.moveTo(-long, 0)
      context.lineTo(long, 0)
      for (let i = -2; i <= 2; i++) {
        context.moveTo(i * long * 0.26, 0)
        context.lineTo(i * long * 0.26 + wide * 0.8, -wide * 0.7)
        context.moveTo(i * long * 0.26, 0)
        context.lineTo(i * long * 0.26 + wide * 0.8, wide * 0.7)
      }
      context.stroke()
      context.restore()
    })
  }
}
