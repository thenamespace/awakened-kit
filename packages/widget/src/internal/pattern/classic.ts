import { type Draw, fillDisc, fillPolygon, overGrid } from "./shapes.ts"

/** @internal */
export const classic: Record<
  "rays" | "stripes" | "dots" | "checks" | "grid" | "zigzag" | "plaid" | "argyle" | "houndstooth",
  Draw
> = {
  rays: ({ color, context, density, reach }) => {
    const count = Math.max(3, Math.round(22 * density))
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.25) / count) * Math.PI * 2
      context.fillStyle = color(i)
      context.beginPath()
      context.moveTo(0, 0)
      context.arc(0, 0, reach, a, a + Math.PI / count)
      context.fill()
    }
  },
  stripes: ({ color, context, density, reach }) => {
    const width = 17 / density
    for (let i = 0, x = -reach; x < reach; i++, x += width * 2) {
      context.fillStyle = color(i)
      context.fillRect(x, -reach, width, reach * 2)
    }
  },
  dots: (brush) => {
    const gap = 24 / brush.density
    overGrid(brush, gap, gap * 0.866, (x, y, column, row) => {
      fillDisc(brush.context, x + (row % 2 === 0 ? 0 : gap / 2), y, gap * 0.27, brush.color(Math.abs(column + row * 2)))
    })
  },
  checks: (brush) => {
    const side = 21 / brush.density
    overGrid(brush, side, side, (x, y, column, row) => {
      if ((column + row) % 2 !== 0) return
      brush.context.fillStyle = brush.color(Math.abs(row))
      brush.context.fillRect(x, y, side, side)
    })
  },
  grid: ({ color, context, density, reach }) => {
    const gap = 9 / density
    const lines = Math.ceil(reach / gap)
    for (let i = -lines; i <= lines; i++) {
      const isMain = i % 5 === 0
      context.globalAlpha = isMain ? 1 : 0.45
      context.fillStyle = color(isMain ? 0 : 1)
      const width = isMain ? 0.9 : 0.5
      context.fillRect(i * gap - width / 2, -reach, width, reach * 2)
      context.fillRect(-reach, i * gap - width / 2, reach * 2, width)
    }
    context.globalAlpha = 1
  },
  zigzag: ({ color, context, density, reach }) => {
    const gap = 26 / density
    const step = 17
    context.lineWidth = gap * 0.42
    context.lineJoin = "miter"
    for (let i = 0, y = -reach; y < reach + gap; i++, y += gap) {
      context.strokeStyle = color(i)
      context.beginPath()
      for (let j = 0, x = -reach; x < reach + step; j++, x += step) context.lineTo(x, y + (j % 2 === 0 ? 0 : 11))
      context.stroke()
    }
  },
  plaid: ({ color, context, density, reach }) => {
    const size = 74 / density
    const bands = [[0, 0.34, 0], [0.44, 0.05, 1], [0.72, 0.12, 2], [0.9, 0.03, 1]] as const
    for (let at = -reach; at < reach; at += size) {
      for (const [from, width, index] of bands) {
        context.fillStyle = color(index)
        context.globalAlpha = 0.6
        context.fillRect(at + from * size, -reach, width * size, reach * 2)
        context.fillRect(-reach, at + from * size, reach * 2, width * size)
      }
    }
    context.globalAlpha = 1
  },
  argyle: (brush) => {
    const w = 46 / brush.density
    const h = w * 1.55
    overGrid(brush, w, h, (x, y, column, row) => {
      const points = [[x, y - h / 2], [x + w / 2, y], [x, y + h / 2], [x - w / 2, y]] as const
      fillPolygon(brush.context, points, brush.color(Math.abs(column + row) % 2))
    })
    brush.context.strokeStyle = brush.color(2)
    brush.context.lineWidth = 1
    brush.context.setLineDash([4, 3])
    overGrid(brush, w, h, (x, y) => {
      brush.context.beginPath()
      brush.context.moveTo(x - w / 2, y - h / 2)
      brush.context.lineTo(x + w / 2, y + h / 2)
      brush.context.moveTo(x + w / 2, y - h / 2)
      brush.context.lineTo(x - w / 2, y + h / 2)
      brush.context.stroke()
    })
    brush.context.setLineDash([])
  },
  houndstooth: (brush) => {
    const side = 32 / brush.density
    const q = side / 4
    // One tooth and its four corners, on a square of four by four.
    const shapes = [
      [[0, 0], [2, 0], [2, 2], [0, 2]],
      [[2, 0], [3, 0], [2, 1]],
      [[4, 0], [4, 1], [2, 3], [2, 2]],
      [[0, 2], [1, 2], [0, 3]],
      [[2, 2], [2, 3], [1, 4], [0, 4]]
    ] as const
    overGrid(brush, side, side, (x, y, column, row) => {
      const colour = brush.color(Math.abs(column + row))
      for (const shape of shapes) {
        fillPolygon(brush.context, shape.map(([i, j]) => [x + i * q, y + j * q] as const), colour)
      }
    })
  }
}
