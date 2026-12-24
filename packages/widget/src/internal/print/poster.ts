/** The picture that is shared: the card on the look's own ground, with what it says next to it. */
import type { Shape } from "../../Share.ts"
import { makeCanvas } from "../look/canvas.ts"
import { alphaOf } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import { paintPatterns } from "../pattern/paint.ts"
import { eyeColour, printEyes } from "./eyes.ts"
import { cover, printGround } from "./pack.ts"
import { fit, type Type, typeOf } from "./type.ts"

type Context = CanvasRenderingContext2D

interface Plan {
  readonly width: number
  readonly height: number
  /** The middle of the card and its height. */
  readonly card: { readonly x: number; readonly y: number; readonly size: number }
  readonly words: { readonly x: number; readonly width: number; readonly align: "left" | "center" }
  /** The large text: the middle of it beside the card, or its first line under it. */
  readonly title: { readonly y: number; readonly size: number; readonly lines: number; readonly isMiddle: boolean }
  readonly brand: number
  readonly footer: number
}

/** @internal */
export const plans: Readonly<Record<Shape, Plan>> = {
  wide: {
    width: 1600,
    height: 900,
    card: { x: 1172, y: 462, size: 720 },
    words: { x: 104, width: 720, align: "left" },
    title: { y: 450, size: 132, lines: 4, isMiddle: true },
    brand: 122,
    footer: 806
  },
  square: {
    width: 1200,
    height: 1200,
    card: { x: 600, y: 486, size: 730 },
    words: { x: 600, width: 1010, align: "center" },
    title: { y: 976, size: 92, lines: 1, isMiddle: false },
    brand: 0,
    footer: 1120
  },
  tall: {
    width: 1080,
    height: 1920,
    card: { x: 540, y: 850, size: 960 },
    words: { x: 540, width: 900, align: "center" },
    title: { y: 1500, size: 116, lines: 2, isMiddle: false },
    brand: 190,
    footer: 1780
  }
}

/** @internal */
export interface PosterWords {
  readonly title: string
  readonly text: string
  readonly footer: string
}

const linesOf = (context: Context, text: string, width: number): ReadonlyArray<string> => {
  const lines: Array<string> = []
  let line = ""
  for (const word of text.split(/\s+/u)) {
    const longer = line === "" ? word : `${line} ${word}`
    if (line !== "" && context.measureText(longer).width > width) {
      lines.push(line)
      line = word
    } else line = longer
  }

  return [...lines, line]
}

/** Sets a text as large as its lines allow. */
const setTitle = (context: Context, { font, weight }: Type, text: string, { title, words }: Plan) => {
  let { size } = title
  for (;; size -= 2) {
    context.font = font(weight, size)
    context.letterSpacing = `${-size * 0.026}px`
    const lines = linesOf(context, text, words.width)
    const isFitting = lines.length <= title.lines &&
      lines.every((line) => context.measureText(line).width <= words.width)
    if (!isFitting && size > 40) continue
    // As even as they can be, so no word is left alone on the last one.
    let even = lines
    for (let width = words.width; width > size; width -= size / 4) {
      const narrower = linesOf(context, text, width)
      if (narrower.length > lines.length) break
      even = narrower
    }

    return { size, lines: even }
  }
}

/** What is behind everything, and the colour of the words on it. */
const printBehind = (context: Context, look: Look, { card, height, width, words }: Plan): string => {
  const { appearance: { page, share: { picture } }, palette, pictures } = look
  const image = picture.image === null ? undefined : pictures.get(picture.image)
  // Under words: across from the left beside the card, and up from below it.
  const shade = (colour: string, power: number) => {
    const wash = words.align === "left"
      ? context.createLinearGradient(0, 0, width * 0.72, 0)
      : context.createLinearGradient(0, height, 0, height * 0.45)
    wash.addColorStop(0, alphaOf(colour, power))
    wash.addColorStop(0.55, alphaOf(colour, power * 0.8))
    wash.addColorStop(1, alphaOf(colour, 0))
    context.fillStyle = wash
    context.fillRect(0, 0, width, height)
  }
  if (image !== undefined) {
    cover(context, image)
    shade("#000000", 0.72)

    return "#ffffff"
  }
  if (picture.background === "light") {
    context.fillStyle = page.color
    context.fillRect(0, 0, width, height)

    return "#ffffff"
  }
  printGround(context, look)
  paintPatterns(context, look, { across: card.x / width, middle: card.y / height, unit: card.size / 300 })
  const glow = context.createRadialGradient(card.x, card.y, 0, card.x, card.y, card.size)
  glow.addColorStop(0, alphaOf("#ffffff", 0.3))
  glow.addColorStop(1, alphaOf("#ffffff", 0))
  context.fillStyle = glow
  context.fillRect(0, 0, width, height)
  shade(palette.foil, 0.92)

  return palette.ink
}

/** `portrait` is the card, as large as the poster and clear around it. @internal */
export const printPoster = (
  look: Look,
  shape: Shape,
  { footer, text, title }: PosterWords,
  portrait: HTMLCanvasElement
): HTMLCanvasElement => {
  const plan = plans[shape]
  const { brand, height, width, words } = plan
  const { canvas, context } = makeCanvas(width, height)
  const { appearance: { eyes, print, share: { picture } }, pictures } = look
  const type = typeOf(look)
  const { font, write } = type
  const isLit = picture.background === "light" && picture.image === null
  const isPicture = picture.image !== null && pictures.has(picture.image)
  const ink = printBehind(context, look, plan)

  context.save()
  if (!isLit) {
    context.shadowColor = "rgb(0 0 0 / 0.45)"
    context.shadowBlur = 90
    context.shadowOffsetY = 40
  }
  context.drawImage(portrait, 0, 0)
  context.restore()
  if (isLit) {
    // The dots reach under the words, and must not break into the letters.
    const { color } = look.appearance.page
    const wash = words.align === "left"
      ? context.createLinearGradient(0, 0, width * 0.56, 0)
      : context.createLinearGradient(0, height, 0, height * 0.62)
    wash.addColorStop(0, alphaOf(color, 0.96))
    wash.addColorStop(0.68, alphaOf(color, 0.88))
    wash.addColorStop(1, alphaOf(color, 0))
    context.fillStyle = wash
    context.fillRect(0, 0, width, height)
    if (words.align === "center" && brand > 0) {
      const top = context.createLinearGradient(0, 0, 0, brand * 1.9)
      top.addColorStop(0, alphaOf(color, 0.94))
      top.addColorStop(0.6, alphaOf(color, 0.84))
      top.addColorStop(1, alphaOf(color, 0))
      context.fillStyle = top
      context.fillRect(0, 0, width, height)
    }
  }

  context.fillStyle = ink
  context.textAlign = words.align
  context.textBaseline = "alphabetic"
  context.fontStretch = "semi-condensed"
  const say = (line: string, y: number, size: number, weight: number, alpha: number) => {
    if (line === "") return
    context.globalAlpha = alpha
    context.letterSpacing = "0px"
    fit(context, line, (px) => font(weight, px), size, words.width)
    context.fillText(line, words.x, y)
    context.globalAlpha = 1
  }

  const { lines, size } = title === "" ? { lines: [], size: 0 } : setTitle(context, type, write(title), plan)
  const leading = size * 0.98
  const under = text === "" ? 0 : 84
  const tall = leading * (lines.length - 1)
  const first = plan.title.isMiddle ? plan.title.y - (tall + under) / 2 + size * 0.35 : plan.title.y
  for (const [i, line] of lines.entries()) context.fillText(line, words.x, first + i * leading)
  say(text, first + tall + under, 44, 550, 0.85)
  say(footer, plan.footer, 32, 550, 0.75)

  if (brand > 0) {
    const logo = print.logo === null ? undefined : pictures.get(print.logo)
    const mark = 92
    const isLeft = words.align === "left"
    if (logo !== undefined) {
      const k = Math.min(280 / (logo.naturalWidth || 1), 64 / (logo.naturalHeight || 1))
      const [w, h] = [logo.naturalWidth * k, logo.naturalHeight * k]
      context.drawImage(logo, isLeft ? words.x : words.x - w / 2, brand - h / 2, w, h)
    } else {
      const label = print.brand === null ? "" : write(print.brand)
      context.letterSpacing = "0px"
      context.font = font(650, 38)
      const eyesWide = eyes.style === "none" ? 0 : mark + (label === "" ? 0 : 20)
      const from = isLeft ? words.x : words.x - (eyesWide + context.measureText(label).width) / 2
      printEyes(context, look, { x: from + mark / 2, y: brand, width: mark }, {
        // A dark band would be lost on a dark ground.
        band: isLit || isPicture ? "#ffffff" : eyes.band,
        eye: isLit || isPicture ? "#0d0d0f" : eyeColour(look)
      }, true)
      context.textAlign = "left"
      context.fillText(label, from + eyesWide, brand + 13)
    }
  }

  return canvas
}
