/** What is printed: the shell, the label with the name, and the one with the facts. */
import { makeCanvas } from "../../look/canvas.ts"
import { cssToHex, isLight } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import { paintPatterns } from "../../pattern/paint.ts"
import type { Face } from "../../print/card.ts"
import { type FactLines, setFacts } from "../../print/facts.ts"
import { cover, printGround } from "../../print/pack.ts"
import { fit, type Type, typeOf } from "../../print/type.ts"
import { labels } from "./labels.ts"
import { printed } from "./shape.ts"

type Context = CanvasRenderingContext2D

/** Points of a label to one unit of the egg. */
const fine = 800

/** The labels on paper, in points. @internal */
export const papers = {
  name: { w: labels.name.w * 2 * fine, h: labels.name.h * 2 * fine },
  facts: { w: labels.facts.w * 2 * fine, h: labels.facts.h * 2 * fine }
} as const

/** Where the name is on its label, so a real field can be exactly over it. @internal */
export const nameLine = { base: 138, size: 112, tracking: -2.4, most: papers.name.w - 130 } as const
const underLine = { base: 202, size: 47, most: papers.name.w - 170 } as const
const factLines = { left: 52, right: papers.facts.w - 52, step: 88, size: { most: 47, least: 27 } } as const

/** The shell, which is a sheet as large as `printed`. @internal */
export const printShell = (context: Context, look: Look): void => {
  const wrap = look.appearance.egg.wrap === null ? undefined : look.pictures.get(look.appearance.egg.wrap)
  printGround(context, look)
  if (wrap === undefined) paintPatterns(context, look, { middle: 0.47, unit: context.canvas.width / printed.w / 172 })
  else cover(context, wrap)
}

const coloursOf = ({ appearance: { egg: { ink, paper } } }: Look) => {
  const ground = cssToHex(paper)

  return { paper: ground, ink: ink !== null ? cssToHex(ink) : isLight(ground) ? "#17130f" : "#ffffff" }
}

const begin = (context: Context, { h, w }: typeof papers[keyof typeof papers], paper: string) => {
  const k = context.canvas.width / w
  context.setTransform(k, 0, 0, k, 0, 0)
  context.globalAlpha = 1
  context.fillStyle = paper
  context.fillRect(0, 0, w, h)
  context.fontStretch = "semi-condensed"
  context.textBaseline = "alphabetic"
}

const fitName = (context: Context, { font, weight }: Type, name: string): number => {
  context.fontStretch = "semi-condensed"
  context.letterSpacing = `${nameLine.tracking}px`

  return fit(context, name, (size) => font(weight, size), nameLine.size, nameLine.most)
}

/** The size a name is set at, in points of its label. @internal */
export const nameSize = (look: Look, name: string): number => fitName(makeCanvas(1, 1).context, typeOf(look), name)

/** @internal */
export const printName = (context: Context, look: Look, { caret, line, name }: Face): void => {
  const { ink, paper } = coloursOf(look)
  const { namePlaceholder } = look.appearance.words
  const type = typeOf(look)
  const middle = papers.name.w / 2
  begin(context, papers.name, paper)
  context.fillStyle = ink
  context.textAlign = "center"
  const size = fitName(context, type, name || namePlaceholder)
  const base = nameLine.base - (nameLine.size - size) * 0.3
  context.globalAlpha = name !== "" ? 1 : caret === undefined ? 0.5 : 0.34
  context.fillText(name || namePlaceholder, middle, base)
  context.globalAlpha = 1
  if (caret?.isLit === true) {
    const whole = context.measureText(name || namePlaceholder).width
    const x = middle - whole / 2 + (name === "" ? -10 : context.measureText(name.slice(0, caret.at)).width)
    context.beginPath()
    context.roundRect(x - 1, base - size * 0.82, 7.5, size * 1.02, 3.7)
    context.fill()
  }
  context.letterSpacing = "0px"
  fit(context, line, (px) => type.font(500, px), underLine.size, underLine.most)
  context.globalAlpha = 0.72
  context.fillText(line, middle, underLine.base)
  context.globalAlpha = 1
}

/** The lines of so many facts, around the middle of their label. @internal */
export const linesFor = (count: number): FactLines => ({
  ...factLines,
  base: papers.facts.h / 2 - ((count - 1) * factLines.step) / 2 + 16
})

/** How much of its height the label needs for so many facts. @internal */
export const tallFor = (count: number): number => Math.min(1, (count * factLines.step + 48) / papers.facts.h)

/** @internal */
export const printLabel = (context: Context, look: Look, { facts }: Face): void => {
  const { ink, paper } = coloursOf(look)
  begin(context, papers.facts, paper)
  setFacts(context, typeOf(look), facts, ink, linesFor(facts.length))
}
