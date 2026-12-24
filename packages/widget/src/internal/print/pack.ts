import { bytesOf, cssToHex, isLight } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import { randomFrom } from "../look/random.ts"
import { paintPatterns } from "../pattern/paint.ts"
import { eyeColour, printEyes } from "./eyes.ts"
import { type Box, canRead } from "./legible.ts"
import { eyesAt, pack } from "./measures.ts"
import { printStickers } from "./stickers.ts"
import { fill, fit, type Type, typeOf } from "./type.ts"

type Context = CanvasRenderingContext2D

/** The pack's own colour, from edge to edge. @internal */
export const printGround = (context: Context, { palette: { angle, foil, foilEnd } }: Look): void => {
  const { height, width } = context.canvas
  context.fillStyle = foil
  if (foilEnd !== null) {
    const a = (angle * Math.PI) / 180
    const [x, y] = [Math.sin(a), Math.cos(a)]
    const far = (Math.abs(x) * width + Math.abs(y) * height) / 2
    const [cx, cy] = [width / 2, height / 2]
    const wash = context.createLinearGradient(cx - x * far, cy - y * far, cx + x * far, cy + y * far)
    wash.addColorStop(0, foil)
    wash.addColorStop(1, foilEnd)
    context.fillStyle = wash
  }
  context.fillRect(0, 0, width, height)
}

/** Fills the canvas with a picture. @internal */
export const cover = (context: Context, image: HTMLImageElement): void => {
  const { height, width } = context.canvas
  const [w, h] = [image.naturalWidth || width, image.naturalHeight || height]
  const k = Math.max(width / w, height / h)
  context.drawImage(image, (width - w * k) / 2, (height - h * k) / 2, w * k, h * k)
}

const chevron = (context: Context, x: number, y: number, size: number, colour: string) => {
  context.strokeStyle = colour
  context.lineWidth = size * 0.52
  context.lineCap = "round"
  context.lineJoin = "round"
  context.beginPath()
  context.moveTo(x, y - size)
  context.lineTo(x + size, y)
  context.lineTo(x, y + size)
  context.stroke()
}

/** Black on white shows on any pack and against the dark page. On a near-white pack it is the other way round. */
const tapeOf = ({ appearance: { print: { strip } }, palette: { foil } }: Look) => {
  const [r, g, b] = bytesOf(foil)
  const isPale = Math.min(r, g, b) > 200
  const tape = strip.color ?? (isPale ? "#0d0d0f" : "#ffffff")

  return { tape, ink: strip.ink ?? (isLight(tape) ? "#0d0d0f" : "#ffffff") }
}

const printStrip = (context: Context, look: Look, { font, write }: Type) => {
  const { width } = context.canvas
  const k = width / pack.w
  const { ink, tape } = tapeOf(look)
  context.fillStyle = tape
  context.fillRect(0, (pack.strip - pack.band) * k, width, pack.band * k)
  const middle = (pack.strip - pack.band / 2) * k
  const text = write(look.appearance.print.strip.text)
  context.fillStyle = ink
  context.textAlign = "left"
  fit(context, text, (size) => font(650, size), 10.5 * k, width * 0.7)
  context.fillText(text, 9 * k, middle + 3.7 * k)
  const from = 9 * k + context.measureText(text).width + 9 * k
  for (let x = from; x < width - 8 * k; x += 10 * k) {
    context.globalAlpha = 1 - 0.8 * ((x - from) / (width - from))
    chevron(context, x, middle, 3.4 * k, ink)
  }
  context.globalAlpha = 1
}

const printBarcode = (context: Context, { id, palette: { ink } }: Look, right: number, top: number, h: number) => {
  const random = randomFrom(`${id}/barcode`)
  const bar = h * 0.055
  context.fillStyle = ink
  for (let x = right - bar * 44; x < right - bar;) {
    const wide = bar * (1 + Math.floor(random() * 3))
    context.fillRect(x, top, Math.min(wide, right - x), h)
    x += wide + bar * (1 + Math.floor(random() * 2))
  }
}

const printText = (context: Context, look: Look, type: Type) => {
  const { height, width } = context.canvas
  const { appearance: { print }, palette, pictures } = look
  const { font, weight, write } = type
  const isCentred = print.align === "center"
  const edge = width * 0.082
  const x = isCentred ? width / 2 : edge
  const title = print.title === null ? "" : write(fill(print.title, look))
  const under = print.subtitle === null ? "" : write(fill(print.subtitle, look))
  // An NFT without a name is called after its collection, and one line says that once.
  const subtitle = title.includes(under) ? "" : under
  context.fontStretch = "semi-condensed"
  context.textBaseline = "alphabetic"

  const needsLabel = (box: Box, lose?: number) =>
    print.label === null ? !canRead(context.canvas, palette.ink, box, lose) : print.label !== "none"
  const plate = (box: Box) => {
    context.fillStyle = palette.foil
    context.beginPath()
    context.roundRect(box.x, box.y, box.w, box.h, width * 0.025)
    context.fill()
  }

  let ink = palette.ink
  context.letterSpacing = `${-width * 0.0035}px`
  const size = fit(context, title, (size) => font(weight, size), width * 0.135, width * 0.84)
  if (title !== "" || subtitle !== "") {
    // As much room over the capitals as under the last line.
    const room = height * 0.023
    const top = (title === "" ? height * 0.863 : height * 0.845 - context.measureText("H").actualBoundingBoxAscent) -
      room
    const bottom = height * (subtitle === "" ? 0.845 : 0.888) + room
    const box = { x: width * 0.045, y: top, w: width * 0.91, h: bottom - top }
    if (print.label === "band") {
      context.fillStyle = palette.ink
      context.fillRect(0, box.y, width, box.h)
      ink = palette.foil
    } else {
      // The shapes of a pattern hide whole letters when the letters are small.
      const lose = 0.1 * (size / (width * 0.135)) ** 2
      const line = { x, y: height * 0.86, w: width * 0.5, h: height * 0.03 }
      const isLost = needsLabel(box, lose) || (subtitle !== "" && !isCentred && needsLabel(line, 0.02))
      if (isLost) plate(box)
    }
  }
  context.textAlign = isCentred ? "center" : "left"
  context.fillStyle = ink
  context.fillText(title, isCentred ? x : width * 0.08, height * 0.845)
  context.letterSpacing = "0px"
  fit(context, subtitle, (size) => font(500, size), width * 0.05, width * 0.84)
  context.globalAlpha = 0.8
  context.fillText(subtitle, x, height * 0.885)
  context.globalAlpha = 1

  /** A line at the top, on a label of its own where it needs one. */
  const line = (text: string, at: number, base: number, size: number) => {
    const wide = context.measureText(text).width
    const left = context.textAlign === "center" ? at - wide / 2 : context.textAlign === "right" ? at - wide : at
    const pad = size * 0.4
    const box = { x: left - pad, y: base - size * 1.12, w: wide + pad * 2, h: size * 1.54 }
    if (needsLabel(box)) plate(box)
    context.fillStyle = palette.ink
    context.fillText(text, at, base)
  }

  const logo = print.logo === null ? undefined : pictures.get(print.logo)
  if (logo !== undefined) {
    const [w, h] = [logo.naturalWidth || 1, logo.naturalHeight || 1]
    const k = Math.min((width * 0.09) / h, (width * 0.5) / w)
    context.drawImage(logo, isCentred ? (width - w * k) / 2 : edge, height * 0.236 - h * k, w * k, h * k)
  } else if (print.brand !== null) {
    context.font = font(600, width * 0.056)
    line(write(print.brand), x, height * 0.232, width * 0.056)
  }

  context.textAlign = "right"
  // A centred brand takes the middle, so what is beside it gets smaller.
  if (print.barcode) printBarcode(context, look, width - edge, height * 0.198, height * (isCentred ? 0.024 : 0.036))
  if (print.edition === null) return
  context.font = font(500, width * 0.036)
  line(write(fill(print.edition, look)), width - edge, height * (print.barcode ? 0.262 : 0.23), width * 0.036)
}

/** Eyes without a band need quiet around them. On a loud pattern the pack's own colour comes up behind them. @internal */
export const clearEyes = (
  context: Context,
  look: Look,
  at: { readonly x: number; readonly y: number; readonly width: number }
) => {
  const { foil } = look.palette
  const box = { x: at.x - at.width * 0.36, y: at.y - at.width * 0.1, w: at.width * 0.72, h: at.width * 0.24 }
  if (look.appearance.eyes.style !== "bare" || canRead(context.canvas, cssToHex(eyeColour(look)), box)) return
  context.save()
  context.translate(at.x, at.y + at.width * 0.02)
  context.scale(1, 0.52)
  const wash = context.createRadialGradient(0, 0, 0, 0, 0, at.width * 0.62)
  wash.addColorStop(0, foil)
  wash.addColorStop(0.6, `${foil}f0`)
  wash.addColorStop(1, `${foil}00`)
  context.fillStyle = wash
  context.fillRect(-at.width, -at.width, at.width * 2, at.width * 2)
  context.restore()
}

/** The whole front of the pack. @internal */
export const printPack = (context: Context, look: Look): void => {
  const { height, width } = context.canvas
  const { appearance: { eyes, print }, pictures } = look
  const type = typeOf(look)
  const wrap = print.wrap === null ? undefined : pictures.get(print.wrap)
  printGround(context, look)
  if (wrap === undefined) paintPatterns(context, look, { middle: eyesAt })
  else cover(context, wrap)
  const at = { x: width / 2, y: height * eyesAt, width: width * 0.76 * eyes.size }
  clearEyes(context, look, at)
  printEyes(context, look, at, {
    band: eyes.band,
    eye: eyeColour(look)
  })
  printText(context, look, type)
  printStickers(context, look)
  printStrip(context, look, type)
}

/** The loose end of the tape. @internal */
export const printTab = (context: Context, look: Look): void => {
  const { height, width } = context.canvas
  const { ink, tape } = tapeOf(look)
  context.fillStyle = tape
  context.fillRect(0, 0, width, height)
  chevron(context, width * 0.36, height / 2, height * 0.2, ink)
}

/** The pack a few millimetres high, for the button: no text, and larger eyes. @internal */
export const printSmallPack = (context: Context, look: Look): void => {
  const { height, width } = context.canvas
  const wrap = look.appearance.print.wrap === null ? undefined : look.pictures.get(look.appearance.print.wrap)
  printGround(context, look)
  if (wrap === undefined) paintPatterns(context, look, { middle: 0.47 })
  else cover(context, wrap)
  printEyes(context, look, { x: width / 2, y: height * 0.466, width: width * 0.73 }, {
    band: look.appearance.eyes.band,
    eye: eyeColour(look)
  })
}

/** White where the material is, black where the pack is matte. `null` when it is everywhere. @internal */
export const printShine = (context: Context, look: Look): boolean => {
  const { height, width } = context.canvas
  const { appearance: { eyes, material }, pictures } = look
  const map = material.shineMap === null ? undefined : pictures.get(material.shineMap)
  if (material.on === "all" && map === undefined) return false
  context.fillStyle = map === undefined ? "#000" : "#fff"
  context.fillRect(0, 0, width, height)
  if (map !== undefined) {
    context.globalCompositeOperation = "multiply"
    cover(context, map)
    context.globalCompositeOperation = "source-over"
  } else if (material.on === "pattern") paintPatterns(context, look, { mask: true, middle: eyesAt })
  else {
    const white = { ...look, palette: { ...look.palette, ink: "#ffffff" } }
    printEyes(context, white, { x: width / 2, y: height * eyesAt, width: width * 0.76 * eyes.size }, {
      band: "#fff",
      eye: "#fff"
    })
    printText(context, {
      ...white,
      appearance: { ...look.appearance, print: { ...look.appearance.print, label: "none" } }
    }, typeOf(look))
  }

  return true
}

/** White where the pack stands out. Answers `false` when nothing does. @internal */
export const printRelief = (context: Context, look: Look): boolean => {
  const { height, width } = context.canvas
  const { emboss, embossMap } = look.appearance.material
  if (emboss === 0) return false
  context.fillStyle = "#000"
  context.fillRect(0, 0, width, height)
  const map = embossMap === null ? undefined : look.pictures.get(embossMap)
  if (map === undefined) paintPatterns(context, look, { mask: true, middle: eyesAt })
  else cover(context, map)

  return true
}
