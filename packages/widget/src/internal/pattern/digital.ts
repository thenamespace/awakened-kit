import { layered, noiseFrom } from "../look/random.ts"
import { type Draw, fillDisc, overGrid } from "./shapes.ts"

const mono = "ui-monospace, SFMono-Regular, Menlo, monospace"

/** @internal */
export const digital: Record<"pixels" | "glitch" | "circuit" | "scanlines" | "ascii" | "matrix", Draw> = {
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
  glitch: ({ color, context, density, random, reach }) => {
    for (let y = -reach; y < reach;) {
      const tall = 1.5 + random() ** 3 * 26
      if (random() < 0.62) {
        const count = Math.ceil(random() * 4 * density)
        for (let i = 0; i < count; i++) {
          const x = (random() * 2 - 1) * reach
          const wide = 14 + random() * 130
          const index = Math.floor(random() * 9)
          context.globalAlpha = 0.9
          context.fillStyle = color(index)
          context.fillRect(x, y, wide, tall)
          context.globalAlpha = 0.6
          context.fillStyle = color(index + 1)
          context.fillRect(x + 5, y, wide, tall * 0.4)
        }
      }
      y += tall
    }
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
  ascii: (brush) => {
    const { color, context, picture } = brush
    const size = 8.6 / brush.density
    const side = Math.ceil(252 / (size * 0.62))
    // The picture itself in letters, from the lightest one to the heaviest.
    const letters = " .:-=+*#%@"
    const reduced = document.createElement("canvas")
    reduced.width = side
    reduced.height = side
    const pixels = reduced.getContext("2d", { willReadFrequently: true })
    if (pixels === null) return
    pixels.drawImage(picture, 0, 0, side, side)
    const { data } = pixels.getImageData(0, 0, side, side)
    context.font = `700 ${size}px ${mono}`
    context.textAlign = "center"
    context.textBaseline = "middle"
    overGrid(brush, size * 0.62, size, (x, y) => {
      const u = Math.floor(((x + 126) / 252) % 1 * side + side) % side
      const v = Math.floor(((y + 126) / 252) % 1 * side + side) % side
      const i = (v * side + u) * 4
      const light = ((data[i] ?? 0) * 0.3 + (data[i + 1] ?? 0) * 0.59 + (data[i + 2] ?? 0) * 0.11) / 255
      const letter = letters[Math.floor((1 - light) * (letters.length - 1))] ?? " "
      if (letter === " ") return
      context.fillStyle = color(light > 0.5 ? 1 : 0)
      context.fillText(letter, x, y)
    })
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
