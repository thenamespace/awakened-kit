import type { Sticker } from "../../Appearance.ts"
import type { Look } from "../look/look.ts"
import { typeOf } from "./type.ts"

const burst = (context: CanvasRenderingContext2D, r: number) => {
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2
    const far = i % 2 === 0 ? r : r * 0.86
    context.lineTo(Math.cos(a) * far, Math.sin(a) * far)
  }
  context.closePath()
}

const outline = (context: CanvasRenderingContext2D, shape: Sticker["shape"], w: number) => {
  context.beginPath()
  switch (shape ?? "burst") {
    case "burst":
      return burst(context, w / 2)
    case "circle":
      return context.arc(0, 0, w / 2, 0, Math.PI * 2)
    case "pill":
      return context.roundRect(-w / 2, -w * 0.18, w, w * 0.36, w * 0.18)
    case "square":
      return context.roundRect(-w / 2, -w / 2, w, w, w * 0.08)
  }
}

/** Sets text on up to three lines, as large as it goes. */
const label = (
  context: CanvasRenderingContext2D,
  text: string,
  w: number,
  h: number,
  font: (size: number) => string
) => {
  const lines = text.split(/\n|\s+/u).filter((line) => line !== "").slice(0, h < w * 0.5 ? 1 : 3)
  const written = h < w * 0.5 ? [text] : lines
  let size = h / Math.max(1, written.length)
  context.font = font(size)
  while (size > 4 && written.some((line) => context.measureText(line).width > w)) context.font = font(size *= 0.94)
  context.textAlign = "center"
  context.textBaseline = "middle"
  for (const [i, line] of written.entries()) context.fillText(line, 0, (i - (written.length - 1) / 2) * size * 0.95)
}

/** @internal */
export const printStickers = (context: CanvasRenderingContext2D, look: Look): void => {
  const { height, width } = context.canvas
  const { font } = typeOf(look)
  for (const sticker of look.appearance.print.stickers) {
    const image = sticker.image === undefined ? undefined : look.pictures.get(sticker.image)
    if (image === undefined && !sticker.text) continue
    const w = width * (sticker.size ?? 0.3)
    context.save()
    context.translate(sticker.x * width, sticker.y * height)
    context.rotate(((sticker.angle ?? 0) * Math.PI) / 180)
    context.shadowColor = "rgb(0 0 0 / 0.28)"
    context.shadowBlur = w * 0.05
    context.shadowOffsetY = w * 0.015
    if (image !== undefined) {
      const h = (w * (image.naturalHeight || 1)) / (image.naturalWidth || 1)
      context.drawImage(image, -w / 2, -h / 2, w, h)
    } else {
      outline(context, sticker.shape, w)
      context.fillStyle = sticker.color ?? "#ffd400"
      context.fill()
      context.shadowColor = "transparent"
      context.fillStyle = sticker.ink ?? "#0d0d0f"
      label(
        context,
        sticker.text ?? "",
        w * 0.66,
        sticker.shape === "pill" ? w * 0.24 : w * 0.52,
        (size) => font(700, size)
      )
    }
    context.restore()
  }
}
