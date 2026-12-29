/** What is wiped through the frost: a name at the foot, and the facts on the back. White is where the frost is gone. */
import { makeCanvas } from "../../look/canvas.ts"
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import { type FactLines, setFacts } from "../../print/facts.ts"
import { fit, type Type, typeOf } from "../../print/type.ts"
import { fine, papers } from "./words.ts"

type Context = CanvasRenderingContext2D

/** The drawings, in points. @internal */
export const sheets = {
  name: { w: papers.name.w * 2 * fine, h: papers.name.h * 2 * fine },
  facts: { w: papers.facts.w * 2 * fine, h: papers.facts.h * 2 * fine }
} as const

/** Where the name is in the frost, so a real field can be exactly over it. @internal */
export const nameLine = { base: 134, size: 112, tracking: -1.6, most: sheets.name.w - 110 } as const
const underLine = { base: 192, size: 41, most: sheets.name.w - 150 } as const
const factLines = { left: 62, right: sheets.facts.w - 62, step: 132, size: { most: 54, least: 30 } } as const

const begin = (context: Context, { h, w }: typeof sheets[keyof typeof sheets]) => {
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.globalAlpha = 1
  context.fillStyle = "#000"
  context.fillRect(0, 0, w, h)
  context.fillStyle = "#fff"
  context.fontStretch = "semi-condensed"
  context.textBaseline = "alphabetic"
}

const fitName = (context: Context, { font, weight }: Type, name: string): number => {
  context.fontStretch = "semi-condensed"
  context.letterSpacing = `${nameLine.tracking}px`

  return fit(context, name, (size) => font(weight, size), nameLine.size, nameLine.most)
}

/** The size a name is set at, in points. @internal */
export const nameSize = (look: Look, name: string): number => fitName(makeCanvas(1, 1).context, typeOf(look), name)

/** @internal */
export const printName = (context: Context, look: Look, { caret, line, name }: Face): void => {
  const { namePlaceholder } = look.appearance.words
  const type = typeOf(look)
  const middle = sheets.name.w / 2
  begin(context, sheets.name)
  context.textAlign = "center"
  const size = fitName(context, type, name || namePlaceholder)
  const base = nameLine.base - (nameLine.size - size) * 0.3
  context.globalAlpha = name !== "" ? 1 : caret === undefined ? 0.6 : 0.42
  context.fillText(name || namePlaceholder, middle, base)
  context.globalAlpha = 1
  if (caret?.isLit === true) {
    const whole = context.measureText(name || namePlaceholder).width
    const x = middle - whole / 2 + (name === "" ? -12 : context.measureText(name.slice(0, caret.at)).width)
    context.beginPath()
    context.roundRect(x - 1, base - size * 0.82, 8, size * 1.02, 4)
    context.fill()
  }
  context.letterSpacing = "0px"
  fit(context, line, (px) => type.font(500, px), underLine.size, underLine.most)
  context.globalAlpha = 0.8
  context.fillText(line, middle, underLine.base)
  context.globalAlpha = 1
}

/** The lines of so many facts, around the middle of the back. @internal */
export const linesFor = (count: number): FactLines => ({
  ...factLines,
  base: sheets.facts.h / 2 - ((count - 1) * factLines.step) / 2 + 16
})

/** @internal */
export const printBack = (context: Context, look: Look, { facts }: Face): void => {
  begin(context, sheets.facts)
  setFacts(context, typeOf(look), facts, "#fff", linesFor(facts.length))
}
