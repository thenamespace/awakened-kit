import { makeCanvas } from "../look/canvas.ts"
import { cssToHex, isLight } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import { paintPatterns } from "../pattern/paint.ts"
import { printEyes } from "./eyes.ts"
import { card } from "./measures.ts"
import { clearEyes, cover, printGround } from "./pack.ts"
import { fit, type Type, typeOf } from "./type.ts"

type Context = CanvasRenderingContext2D

/** What the card says right now. @internal */
export interface Face {
  /** As typed, and empty while it is still being asked. */
  readonly name: string
  /** The name with its parent, or `null` before it can have one. */
  readonly address: string | null
  readonly agent: string | null
  readonly wallet: string | null
  /** Set while somebody types: where the caret stands, and whether it is lit. */
  readonly caret?: { readonly at: number; readonly isLit: boolean } | undefined
}

/** The colours of the part with the name. @internal */
export const plateColours = ({ appearance: { card: { ink, paper } }, palette }: Look) => {
  const ground = paper === null ? palette.foil : cssToHex(paper)

  return {
    paper: ground,
    ink: ink !== null ? cssToHex(ink) : paper === null ? palette.ink : isLight(ground) ? "#17181c" : "#ffffff"
  }
}

/** Where the name is on the plate, so a real field can be exactly over it. @internal */
export const nameLine = { x: 40, base: 126, size: 104, tracking: -2.6 } as const

const fitName = (context: Context, { font, weight }: Type, name: string) => {
  context.fontStretch = "semi-condensed"
  context.letterSpacing = `${nameLine.tracking}px`

  return fit(context, name, (size) => font(weight, size), nameLine.size, card.w - 84)
}

/** The size a name is set at, in the card's units. @internal */
export const nameSize = (look: Look, name: string): number => fitName(makeCanvas(1, 1).context, typeOf(look), name)

const begin = (context: Context, h: number) => {
  const k = context.canvas.width / card.w
  context.setTransform(k, 0, 0, k, 0, 0)
  context.clearRect(0, 0, card.w, h)
  context.fontStretch = "semi-condensed"
  context.textBaseline = "alphabetic"
}

/** The part under the picture: the name, and under it the name on the network. @internal */
export const printPlate = (context: Context, look: Look, { address, caret, name }: Face): void => {
  const { ink, paper } = plateColours(look)
  const { namePlaceholder } = look.appearance.words
  const type = typeOf(look)
  begin(context, card.plate)
  context.textAlign = "left"
  context.fillStyle = ink
  const size = fitName(context, type, name || namePlaceholder)
  if (name === "") {
    context.globalAlpha = caret === undefined ? 0.5 : 0.34
    context.fillText(namePlaceholder, nameLine.x, nameLine.base)
    context.globalAlpha = 1
  } else context.fillText(name, nameLine.x, nameLine.base - (nameLine.size - size) * 0.18)
  if (caret?.isLit === true) {
    const x = nameLine.x + (name === "" ? -4 : context.measureText(name.slice(0, caret.at)).width)
    context.beginPath()
    context.roundRect(x, nameLine.base - size * 0.82, 7, size * 1.02, 3.5)
    context.fill()
  }
  context.letterSpacing = "0px"
  const line = address ?? look.title
  fit(context, line, (px) => type.font(500, px), 38, card.w - 210)
  context.globalAlpha = 0.8
  context.fillText(line, 42, 200)
  context.globalAlpha = 1
  printEyes(context, look, { x: card.w - 87, y: 190, width: 90 }, {
    band: ink,
    eye: look.appearance.eyes.style === "bare" ? ink : paper
  }, true)
}

/** The back of the card without its eyes: those are alive, so they are objects. @internal */
export const printBack = (context: Context, look: Look): void => {
  const { height, width } = context.canvas
  const { back, border, pattern } = look.appearance.card
  const picture = back === null ? undefined : look.pictures.get(back)
  context.globalAlpha = 1
  printGround(context, look)
  if (picture !== undefined) cover(context, picture)
  else if (pattern) paintPatterns(context, look, { middle: 0.5 })
  clearEyes(context, look, { x: width / 2, y: height / 2, width: width * 0.84 * look.appearance.eyes.size })
  context.strokeStyle = border === null ? look.palette.ink : border
  context.globalAlpha = 0.85
  context.lineWidth = width * 0.008
  context.beginPath()
  context.roundRect(
    width * 0.045,
    width * 0.045,
    width * 0.91,
    height - width * 0.09,
    Math.max(0, look.appearance.card.corners * 100 - 18) * (width / card.w)
  )
  context.stroke()
  context.globalAlpha = 1
}

/** The small print, for the back of a card that is awake. @internal */
export const printFacts = (context: Context, look: Look, { address, agent, wallet }: Face): void => {
  const { appearance: { card: { back, facts }, words }, palette } = look
  const { font } = typeOf(look)
  begin(context, card.h)
  // Small print cannot be read on a loud pattern, so it gets a quiet ground.
  if (
    facts.length > 0 && (back !== null || look.layers.some(({ colors, name }) => name !== "rays" || colors !== "tone"))
  ) {
    context.globalAlpha = 0.88
    context.fillStyle = palette.foil
    context.beginPath()
    context.roundRect(48, 494, card.w - 96, facts.length * 80 + 26, 22)
    context.fill()
  }
  const values = {
    name: [words.factName, address],
    agent: [words.factAgent, agent],
    wallet: [words.factWallet, wallet],
    nft: [words.factNft, look.title]
  } as const
  for (const [index, fact] of facts.entries()) {
    const [label, value] = values[fact]
    const y = 560 + index * 80
    context.fillStyle = palette.ink
    context.textAlign = "left"
    context.globalAlpha = 0.75
    context.font = font(500, 38)
    context.fillText(label, 72, y)
    context.globalAlpha = 1
    context.textAlign = "right"
    const text = value ?? words.factNone
    fit(context, text, (px) => font(600, px), 38, 370)
    context.fillText(text, card.w - 72, y)
  }
}
