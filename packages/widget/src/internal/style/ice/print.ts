/** What is written: the name, in letters that stand on the water, and the facts, polished into the ground back of the crystal. */
import { makeCanvas } from "../../look/canvas.ts"
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import { type FactLines, setFacts } from "../../print/facts.ts"
import { fit, type Type, typeOf } from "../../print/type.ts"
import { table } from "./hull.ts"

type Context = CanvasRenderingContext2D

/** Points of the drawings to one unit. @internal */
export const fine = 640

/** Half of each drawing, in units. @internal */
export const papers = {
  name: { w: 1.16, h: 0.23 },
  facts: { w: table.half, h: table.half }
} as const

/** The drawings, in points. @internal */
export const sheets = {
  name: { w: papers.name.w * 2 * fine, h: papers.name.h * 2 * fine },
  facts: { w: papers.facts.w * 2 * fine, h: papers.facts.h * 2 * fine }
} as const

/** Where the name is, so a real field can be exactly over it. It stands on `base`. @internal */
export const nameLine = { base: 176, size: 158, tracking: -2, most: sheets.name.w - 130 } as const
const underLine = { base: 262, size: 44, most: sheets.name.w - 150 } as const
const factLines = { left: 74, right: sheets.facts.w - 74, step: 146, size: { most: 62, least: 30 } } as const

const begin = (context: Context, { h, w }: typeof sheets[keyof typeof sheets]) => {
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.globalAlpha = 1
  context.fillStyle = "#000"
  context.fillRect(0, 0, w, h)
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

/** The name is what is red, and the line under it what is green: they are not made of the same. @internal */
export const printName = (context: Context, look: Look, { caret, line, name }: Face): void => {
  const { namePlaceholder } = look.appearance.words
  const type = typeOf(look)
  const middle = sheets.name.w / 2
  begin(context, sheets.name)
  context.fillStyle = "#f00"
  context.textAlign = "center"
  const size = fitName(context, type, name || namePlaceholder)
  context.globalAlpha = name !== "" ? 1 : caret === undefined ? 0.6 : 0.42
  context.fillText(name || namePlaceholder, middle, nameLine.base)
  context.globalAlpha = 1
  if (caret?.isLit === true) {
    const whole = context.measureText(name || namePlaceholder).width
    const x = middle - whole / 2 + (name === "" ? -14 : context.measureText(name.slice(0, caret.at)).width)
    context.beginPath()
    context.roundRect(x - 1, nameLine.base - size * 0.8, 9, size * 0.86, 4)
    context.fill()
  }
  context.letterSpacing = "0px"
  context.fillStyle = "#0f0"
  fit(context, line, (px) => type.font(500, px), underLine.size, underLine.most)
  context.fillText(line, middle, underLine.base)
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
