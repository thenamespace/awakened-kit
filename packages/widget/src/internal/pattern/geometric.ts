import { cornersOf, type Draw, fillDisc, fillPolygon, overGrid, strokeLine } from "./shapes.ts"

/** @internal */
export const geometric: Record<
  "triangles" | "hexagons" | "terrazzo" | "mosaic" | "memphis" | "cubes" | "scales" | "truchet",
  Draw
> = {
  triangles: (brush) => {
    const { color, context, random } = brush
    const w = 52 / brush.density
    const h = w * 0.866
    overGrid(brush, w / 2, h, (x, y, column, row) => {
      const isUp = (column + row) % 2 === 0
      const [tip, foot] = isUp ? [y, y + h] : [y + h, y]
      context.globalAlpha = 0.2 + random() * 0.8
      fillPolygon(context, [[x, tip], [x + w / 2, foot], [x - w / 2, foot]], color(Math.floor(random() * 9)))
    })
    context.globalAlpha = 1
  },
  hexagons: (brush) => {
    const { color, context, random } = brush
    const r = 23 / brush.density
    overGrid(brush, r * 1.732, r * 1.5, (x, y, _, row) => {
      const at = x + (row % 2 === 0 ? 0 : r * 0.866)
      const corners = cornersOf(at, y, r * 0.88, 6, Math.PI / 6)
      const kind = random()
      if (kind < 0.24) fillPolygon(context, corners, color(Math.floor(random() * 9)))
      else {
        context.lineJoin = "round"
        strokeLine(context, [...corners, corners[0]!, corners[1]!], color(kind < 0.6 ? 0 : 1), 1.6)
      }
    })
  },
  terrazzo: (brush) => {
    const { color, context, random } = brush
    const gap = 21 / brush.density
    overGrid(brush, gap, gap, (gx, gy) => {
      const [x, y] = [gx + (random() - 0.5) * gap, gy + (random() - 0.5) * gap]
      const r = gap * (0.12 + random() ** 2 * 0.5)
      const turn = random() * 6
      const corners = cornersOf(x, y, r, 4 + Math.floor(random() * 3), turn).map(
        ([u, v]) => [u + (random() - 0.5) * r * 0.9, v + (random() - 0.5) * r * 0.9] as const
      )
      fillPolygon(context, corners, color(Math.floor(random() * 9)))
    })
  },
  mosaic: (brush) => {
    const { color, context, random } = brush
    const side = 23 / brush.density
    // The corners of the tiles are moved together, so the gaps between them stay even.
    const moved = new Map<string, readonly [number, number]>()
    const corner = (column: number, row: number) => {
      const key = `${column},${row}`
      const known = moved.get(key)
      if (known !== undefined) return known
      const at = [(column + (random() - 0.5) * 0.6) * side, (row + (random() - 0.5) * 0.6) * side] as const
      moved.set(key, at)

      return at
    }
    overGrid(brush, side, side, (_x, _y, column, row) => {
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i = 0, j = 0]) => corner(column + i, row + j))
      const [mx, my] = [0, 1].map((k) => corners.reduce((sum, at) => sum + (at[k] ?? 0), 0) / 4) as [number, number]
      context.globalAlpha = 0.35 + random() * 0.65
      fillPolygon(
        context,
        corners.map(([x, y]) => [mx + (x - mx) * 0.9, my + (y - my) * 0.9] as const),
        color(Math.floor(random() * 9))
      )
    })
    context.globalAlpha = 1
  },
  memphis: (brush) => {
    const { color, context, random } = brush
    const gap = 47 / brush.density
    overGrid(brush, gap, gap, (gx, gy) => {
      context.save()
      context.translate(gx + (random() - 0.5) * gap * 0.7, gy + (random() - 0.5) * gap * 0.7)
      context.rotate(random() * Math.PI * 2)
      const colour = color(Math.floor(random() * 9))
      context.lineCap = "round"
      context.lineJoin = "round"
      const kind = Math.floor(random() * 6)
      if (kind === 0) fillPolygon(context, cornersOf(0, 0, 11, 3), colour)
      else if (kind === 1) strokeLine(context, [[-16, 0], [-10, 7], [-4, 0], [2, 7], [8, 0], [14, 7]], colour, 3)
      else if (kind === 2) {
        context.strokeStyle = colour
        context.lineWidth = 3
        context.beginPath()
        context.arc(0, 0, 9, 0, Math.PI * 2)
        context.stroke()
      } else if (kind === 3) {
        strokeLine(context, [[-8, 0], [8, 0]], colour, 3.2)
        strokeLine(context, [[0, -8], [0, 8]], colour, 3.2)
      } else if (kind === 4) {
        for (let i = 0; i < 9; i++) fillDisc(context, (i % 3) * 6 - 6, Math.floor(i / 3) * 6 - 6, 1.6, colour)
      } else {
        context.fillStyle = colour
        context.beginPath()
        context.arc(0, 0, 12, 0, Math.PI)
        context.fill()
      }
      context.restore()
    })
  },
  cubes: (brush) => {
    const { color, context } = brush
    const r = 25 / brush.density
    overGrid(brush, r * 1.732, r * 1.5, (x, y, _, row) => {
      const at = x + (row % 2 === 0 ? 0 : r * 0.866)
      const corners = cornersOf(at, y, r, 6, Math.PI / 6)
      const face = (i: number, j: number, k: number) => [corners[i]!, corners[j]!, corners[k]!, [at, y] as const]
      fillPolygon(context, face(3, 4, 5), color(2))
      fillPolygon(context, face(5, 0, 1), color(1))
      fillPolygon(context, face(1, 2, 3), color(0))
    })
  },
  scales: (brush) => {
    const { color, context } = brush
    const r = 22 / brush.density
    overGrid(brush, r * 2, r / 2, (x, y, column, row) => {
      const at = x + (row % 2 === 0 ? 0 : r)
      // Each row covers the one behind it, so what is behind has to go first.
      context.globalCompositeOperation = "destination-out"
      fillDisc(context, at, y, r, "#000")
      context.globalCompositeOperation = "source-over"
      context.lineWidth = r * 0.13
      for (let ring = 0; ring < 3; ring++) {
        context.strokeStyle = color(Math.abs(column + row) + ring)
        context.beginPath()
        context.arc(at, y, r * (0.92 - ring * 0.3), 0, Math.PI * 2)
        context.stroke()
      }
    })
  },
  truchet: (brush) => {
    const { color, context, random } = brush
    const side = 27 / brush.density
    context.lineWidth = side * 0.26
    overGrid(brush, side, side, (x, y) => {
      const isTurned = random() < 0.5
      context.strokeStyle = color(0)
      for (const end of [0, 1]) {
        const [cx, cy] = [x + (isTurned ? 1 - end : end) * side, y + end * side]
        context.beginPath()
        const from = isTurned ? (end === 0 ? Math.PI / 2 : -Math.PI / 2) : end === 0 ? 0 : Math.PI
        context.arc(cx, cy, side / 2, from, from + Math.PI / 2)
        context.stroke()
      }
    })
  }
}
