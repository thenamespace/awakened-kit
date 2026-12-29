import type { Look } from "../look/look.ts"
import { begin, type Face, type PrintedFact } from "./card.ts"
import { card } from "./measures.ts"
import { type Type, typeOf } from "./type.ts"

type Context = CanvasRenderingContext2D

/** Where the lines are on the back, so real links can be exactly over them. @internal */
export const factLine = { x: 48, base: 560, step: 80, over: 52 } as const

/** The least space between a label and its value. */
const gap = 40

/** The small arrow that says a line goes somewhere. */
const arrow = { size: 14, gap: 14, base: 5 } as const

const drawArrow = (context: Context, x: number, y: number): void => {
  const { size } = arrow
  context.lineWidth = 4
  context.lineCap = "round"
  context.lineJoin = "round"
  context.beginPath()
  context.moveTo(x - size, y)
  context.lineTo(x, y - size)
  context.moveTo(x - size * 0.8, y - size)
  context.lineTo(x, y - size)
  context.lineTo(x, y - size * 0.2)
  context.stroke()
}

/** Where lines are set, and how large they may be. @internal */
export interface FactLines {
  readonly left: number
  readonly right: number
  /** The first line, and from each to the next. */
  readonly base: number
  readonly step: number
  readonly size: { readonly most: number; readonly least: number }
}

/** Where a value ends: before its arrow, when it has one. */
const endOf = (link: string | null, right: number): number => link === null ? right : right - arrow.size - arrow.gap

/** The largest size at which every line has its gap. All lines share it, so one long value makes them all smaller. */
const sizeOf = (
  context: Context,
  facts: ReadonlyArray<PrintedFact>,
  font: (weight: number, size: number) => string,
  { left, right, size: sizes }: FactLines
): number => {
  const isTight = (size: number) =>
    facts.some(({ label, link, value }) => {
      context.font = font(500, size)
      const start = left + context.measureText(label).width + gap
      context.font = font(600, size)

      return start + context.measureText(value).width > endOf(link, right)
    })
  let size: number = sizes.most
  while (size > sizes.least && isTight(size)) size--

  return size
}

/** Leaves the middle out, because a name ends in its parent and an NFT in its number. */
const shorten = (context: Context, text: string, width: number): string => {
  const letters = Array.from(text)
  const ending = letters.slice(-9).join("")
  for (let kept = letters.length; kept > 9; kept--) {
    const short = kept === letters.length ? text : `${letters.slice(0, kept - 9).join("")}…${ending}`
    if (context.measureText(short).width <= width) return short
  }

  return text
}

/** Sets the facts in lines: what each is on the left, and its value on the right. @internal */
export const setFacts = (
  context: Context,
  { font }: Type,
  facts: ReadonlyArray<PrintedFact>,
  ink: string,
  lines: FactLines
): void => {
  const { left, right } = lines
  context.fillStyle = ink
  context.strokeStyle = ink
  const size = sizeOf(context, facts, font, lines)
  for (const [index, { label, link, value }] of facts.entries()) {
    const y = lines.base + index * lines.step
    context.textAlign = "left"
    context.globalAlpha = 0.75
    context.font = font(500, size)
    context.fillText(label, left, y)
    const start = left + context.measureText(label).width + gap
    if (link !== null) drawArrow(context, right, y - arrow.base)
    context.globalAlpha = 1
    context.textAlign = "right"
    context.font = font(600, size)
    const end = endOf(link, right)
    context.fillText(shorten(context, value, end - start), end, y)
  }
}

/** The small print, for the back of a card that is awake. @internal */
export const printFacts = (context: Context, look: Look, { facts }: Face): void => {
  const { appearance: { card: { back } }, palette } = look
  begin(context, card.h)
  // Small print cannot be read on a loud pattern, so it gets a quiet ground.
  if (
    facts.length > 0 && (back !== null || look.layers.some(({ colors, name }) => name !== "rays" || colors !== "tone"))
  ) {
    context.globalAlpha = 0.88
    context.fillStyle = palette.foil
    context.beginPath()
    context.roundRect(factLine.x, 494, card.w - factLine.x * 2, facts.length * factLine.step + 26, 22)
    context.fill()
  }
  setFacts(context, typeOf(look), facts, palette.ink, {
    left: 72,
    right: card.w - 72,
    base: factLine.base,
    step: factLine.step,
    size: { most: 36, least: 22 }
  })
}
