import type { Brush, Name } from "../../Pattern.ts"
import { makeCanvas } from "../look/canvas.ts"
import { isLight } from "../look/colour.ts"
import type { Layer, Look } from "../look/look.ts"
import { pack } from "../print/measures.ts"
import { classic } from "./classic.ts"
import { digital } from "./digital.ts"
import { geometric } from "./geometric.ts"
import { lettering } from "./lettering.ts"
import { organic } from "./organic.ts"
import { picture } from "./picture.ts"
import { print } from "./print.ts"
import { type Draw, overGrid } from "./shapes.ts"
import { space } from "./space.ts"

const builtIn: Readonly<Record<Name, Draw>> = {
  ...classic,
  ...print,
  ...organic,
  ...geometric,
  ...digital,
  ...space,
  ...picture,
  ...lettering
}

// A lighter and a darker shade of whatever is under it.
const tones = {
  onDark: ["rgb(255 255 255 / 0.11)", "rgb(0 0 0 / 0.16)", "rgb(255 255 255 / 0.24)"],
  onLight: ["rgb(255 255 255 / 0.24)", "rgb(0 0 0 / 0.09)", "rgb(255 255 255 / 0.5)"]
} as const

// Thin lines and small things need more to be seen at all.
const fineTones = {
  onDark: ["rgb(255 255 255 / 0.32)", "rgb(0 0 0 / 0.3)", "rgb(255 255 255 / 0.55)"],
  onLight: ["rgb(0 0 0 / 0.2)", "rgb(255 255 255 / 0.62)", "rgb(0 0 0 / 0.34)"]
} as const

const fine: ReadonlySet<Name> = new Set([
  "grid",
  "speed",
  "newsprint",
  "guilloche",
  "marble",
  "contours",
  "memphis",
  "circuit",
  "scanlines",
  "ascii",
  "matrix",
  "stars",
  "nebula",
  "aurora",
  "orbits",
  "constellation",
  "art-halftone",
  "art-outline"
])

const drawImage = (image: HTMLImageElement): Draw => (brush) => {
  const [w, h] = [image.naturalWidth || 1, image.naturalHeight || 1]
  const wide = 84 / brush.density
  overGrid(brush, wide, wide * h / w, (x, y) => {
    brush.context.drawImage(image, x - 0.2, y - 0.2, wide + 0.4, wide * h / w + 0.4)
  })
}

const drawOf = ({ name, pattern }: Layer, pictures: Look["pictures"]): Draw | null => {
  if (name !== null) return builtIn[name] ?? builtIn.rays
  if (pattern.type === "custom") return pattern.draw
  const image = pattern.type === "image" ? pictures.get(pattern.url) : undefined

  return image === undefined ? null : drawImage(image)
}

const colorsOf = ({ colors, name }: Layer, { palette }: Look): ReadonlyArray<string> => {
  if (colors !== "tone") return colors
  const shades = name !== null && fine.has(name) ? fineTones : tones
  const [first, ...others] = isLight(palette.foil) ? shades.onLight : shades.onDark

  // Rays are the default look, and quiet: only one shade.
  return name === "rays" ? [first] : [first, ...others]
}

/**
 * Draws the patterns of a look over a whole canvas. `across` and `middle` are where their middle is, as a part of the width and the height,
 * and `unit` is how large they are: by default the canvas is as wide as a pack. With `mask` everything they cover is white, to press them
 * out of the pack.
 *
 * @internal
 */
export const paintPatterns = (
  context: CanvasRenderingContext2D,
  look: Look,
  { across = 0.5, mask = false, middle, unit = context.canvas.width / pack.w }: {
    readonly across?: number
    readonly mask?: boolean
    readonly middle: number
    readonly unit?: number
  }
): void => {
  const { height, width } = context.canvas
  const { artwork, layers, pictures } = look
  for (const layer of layers) {
    const draw = drawOf(layer, pictures)
    if (draw === null) continue
    // On a sheet of its own, so its strength is that of the whole layer, also where shapes overlap.
    const sheet = makeCanvas(width, height)
    const [x, y] = [width * across, height * middle]
    const { context: ink } = sheet
    ink.translate(x, y)
    ink.scale(unit * layer.scale, unit * layer.scale)
    ink.rotate((layer.angle * Math.PI) / 180)
    const colors = colorsOf(layer, look)
    const logo = look.appearance.print.logo
    draw(
      {
        context: ink,
        reach: Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) / (unit * layer.scale),
        density: layer.density,
        colors,
        color: (index) => colors[Math.abs(index) % colors.length] ?? "#ffffff",
        random: layer.random(),
        picture: artwork.picture,
        figure: artwork.figure?.self ?? null,
        logo: logo === null ? null : pictures.get(logo) ?? null,
        title: look.title,
        number: look.number
      } satisfies Brush
    )
    if (mask) {
      ink.resetTransform()
      ink.globalAlpha = 1
      ink.globalCompositeOperation = "source-in"
      ink.fillStyle = "#fff"
      ink.fillRect(0, 0, width, height)
    }
    context.globalAlpha = mask ? 1 : layer.strength
    context.drawImage(sheet.canvas, 0, 0)
    context.globalAlpha = 1
  }
}
