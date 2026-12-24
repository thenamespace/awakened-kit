import { isLight } from "../look/colour.ts"
import type { Look } from "../look/look.ts"

/** The band is this large, in the units of the drawing. @internal */
export const eyeBand = { w: 25, h: 10.5 } as const

/** A picture of eyes fits in this. @internal */
export const eyePicture = { w: 30, h: 20 } as const

/** The side of a square of the pixel eyes. @internal */
export const eyePixel = 1.25

const shut = "M-8.6 .05Q-6 2.15 -3.4 .05M3.4 .05Q6 2.15 8.6 .05"
const open = "M-9-2.75-3-.25v3L-9 .25v-3ZM9-2.75 3-.25v3L9 .25v-3Z"

const roundedDistance = (x: number, y: number, w: number, h: number, r: number) => {
  const [qx, qy] = [Math.abs(x) - w + r, Math.abs(y) - h + r]

  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r
}

const pixels = (context: CanvasRenderingContext2D, band: string, eye: string, isOpen: boolean) => {
  const side = eyePixel
  for (let j = -4; j < 4; j++) {
    for (let i = -10; i < 10; i++) {
      const [x, y] = [(i + 0.5) * side, (j + 0.5) * side]
      if (roundedDistance(x, y, 12.5, 5.25, 5.25) > 0) continue
      const e = Math.abs(x) - 5.625
      // Open, the outer ends are higher. Shut, the ends turn up.
      const isEye = Math.abs(e) < 2.6 &&
        (isOpen ? Math.abs(y + (e > 0 ? 0.6 : -0.6)) < 1.3 : Math.abs(y - (Math.abs(e) > 2 ? -0.6 : 0.6)) < 0.6)
      context.fillStyle = isEye ? eye : band
      context.fillRect(i * side, j * side, side * 1.02, side * 1.02)
    }
  }
}

/** White on a band. Without one they are on the pack itself, so on a light pack they are ink. @internal */
export const eyeColour = ({ appearance: { eyes }, palette: { foil, ink } }: Look): string =>
  eyes.eye ?? (eyes.style === "bare" && isLight(foil) ? ink : "#ffffff")

/** The outline of the band, around the middle. @internal */
export const bandPath = (style: "visor" | "goggles"): Path2D => {
  const path = new Path2D()
  if (style === "visor") {
    path.roundRect(-12.5, -5.25, 25, 10.5, 5.25)

    return path
  }
  path.arc(-6.2, 0, 6.3, 0, Math.PI * 2)
  path.closePath()
  path.arc(6.2, 0, 6.3, 0, Math.PI * 2)
  path.closePath()
  path.roundRect(-16, -1.3, 32, 2.6, 1.3)

  return path
}

/** Prints the eyes. `width` is that of the band. @internal */
export const printEyes = (
  context: CanvasRenderingContext2D,
  { appearance: { eyes }, pictures }: Look,
  at: { readonly x: number; readonly y: number; readonly width: number },
  colours: { readonly band: string; readonly eye: string },
  isOpen = false
): void => {
  if (eyes.style === "none") return
  context.save()
  context.translate(at.x, at.y)
  const unit = at.width / eyeBand.w
  context.scale(unit, unit)
  if (eyes.style === "image") {
    const url = isOpen ? eyes.awakeImage ?? eyes.image : eyes.image
    const image = url === null ? undefined : pictures.get(url)
    if (image !== undefined) {
      const [w, h] = [image.naturalWidth || 1, image.naturalHeight || 1]
      const k = Math.min(eyePicture.w / w, eyePicture.h / h)
      context.drawImage(image, (-w * k) / 2, (-h * k) / 2, w * k, h * k)
    }
  } else if (eyes.style === "pixel") pixels(context, colours.band, colours.eye, isOpen)
  else {
    if (eyes.style !== "bare") {
      context.fillStyle = colours.band
      context.fill(bandPath(eyes.style))
    }
    if (isOpen) {
      context.fillStyle = colours.eye
      // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- A canvas, not an array.
      context.fill(new Path2D(open))
    } else {
      context.strokeStyle = colours.eye
      context.lineWidth = 1.4
      context.lineCap = "round"
      context.stroke(new Path2D(shut))
    }
  }
  context.restore()
}
