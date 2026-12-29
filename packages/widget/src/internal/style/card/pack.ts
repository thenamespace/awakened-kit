/**
 * The foil pack. Its top strip is a separate sheet whose columns bend around the point the tear has reached, so the foil peels off under
 * the finger.
 */
import type { Print } from "../../../Appearance.ts"
import { Mesh } from "../../gpu/mesh.ts"
import { Node } from "../../gpu/node.ts"
import { faceOut, type Shape, sheetShape, stride } from "../../gpu/shape.ts"
import { textureOf } from "../../gpu/texture.ts"
import { makeCanvas } from "../../look/canvas.ts"
import type { Look } from "../../look/look.ts"
import { pack } from "../../print/measures.ts"
import { printPack, printShine, printTab } from "../../print/pack.ts"
import { mix, smooth } from "../../stage/spring.ts"
import { createSurface } from "../../stage/surface.ts"
import { createRelief } from "./relief.ts"

type Edge = NonNullable<Print["edge"]>
type Side = 1 | -1

const columns = 110
/** The loose end of the tape, past the left edge of the pack. */
const tab = { w: 27, h: pack.band, tuck: 4 } as const
/** The height of the seam, from the middle of the pack. @internal */
export const tearY = pack.h / 2 - pack.strip

/** How far the torn edge is off a straight line at u, 0 to 1 across the pack. */
const ragged = (u: number) => Math.sin(u * 47) * 1.1 + Math.sin(u * 113 + 1.3) * 0.8 + Math.sin(u * 211 + 0.4) * 0.6

const cut: Readonly<Record<Edge, (u: number) => number>> = {
  zigzag: (u) => (Math.abs(((u * 34) % 1) - 0.5) - 0.25) * 6,
  wave: (u) => Math.sin(u * Math.PI * 2 * 11) * 2,
  straight: () => 0
}

/** How far the foil bulges at u, v, with v from the bottom. */
const bulge = (u: number, v: number): number => {
  const side = Math.sqrt(Math.max(0, 1 - Math.abs(u * 2 - 1) ** 3.2))

  return 21 * side * smooth(0.05, 0.3, v) * (1 - smooth(0.68, 0.94, v))
}

/** Which way it faces, from the pack's own curve. Two sheets that meet share it, so no edge shows until it is torn. */
const faceAlong = ({ points }: Shape, facing: Side) => {
  const e = 0.004
  for (let i = 0; i < points.length; i += stride) {
    const u = Math.min(1 - e, Math.max(e, points[i + 6] ?? 0))
    const v = points[i + 7] ?? 0
    const x = (-facing * (bulge(u + e, v) - bulge(u - e, v))) / (2 * e * pack.w)
    const y = (-facing * (bulge(u, v + e) - bulge(u, v - e))) / (2 * e * pack.h)
    const n = Math.hypot(x, y, 1)
    points.set([x / n, y / n, 1 / n], i + 3)
  }
}

interface Sheet {
  readonly shape: Shape
  readonly cutTo: (edge: Edge) => void
}

const createSheet = (rows: number, from: number, to: number, tornAt: "top" | "bottom", facing: Side): Sheet => {
  const shape = sheetShape(1, 1, columns, rows)
  const flat = shape.points.slice()

  return {
    shape,
    cutTo: (edge) => {
      for (let i = 0; i < flat.length; i += stride) {
        const u = (flat[i] ?? 0) + 0.5
        const t = (flat[i + 1] ?? 0) + 0.5
        const [isTorn, isSealed] = tornAt === "top" ? [t > 0.999, t < 0.001] : [t < 0.001, t > 0.999]
        const y = mix(from, to, t) + (isTorn ? ragged(u) : 0) +
          (isSealed ? cut[edge](u) * (tornAt === "bottom" ? 1 : -1) : 0)
        const v = y / pack.h + 0.5
        shape.points.set([(u - 0.5) * pack.w, y, facing * bulge(u, v)], i)
        shape.points.set([u, v], i + 6)
      }
      faceAlong(shape, facing)
      shape.touch()
    }
  }
}

/** A short ribbon with a round end. */
const createRibbon = (): Shape => {
  const shape = sheetShape(1, 1, 24, 2)
  const round = tab.h * 0.42
  for (let i = 0; i < shape.points.length; i += stride) {
    const along = ((shape.points[i] ?? 0) + 0.5) * (tab.w + tab.tuck)
    const inset = along < round ? round - Math.sqrt(round ** 2 - (round - along) ** 2) : 0
    const y = tearY + tab.h / 2 + (shape.points[i + 1] ?? 0) * (tab.h - inset * 2)
    shape.points.set([along - pack.w / 2 - tab.w, y, -0.5], i)
  }

  return shape
}

/** Bends a sheet for a tear that has come `p` of the way. */
const bendSheet = ({ points }: Shape, rest: Float32Array, p: number, side: Side) => {
  const front = (p - 0.5) * pack.w
  for (let i = 0; i < points.length; i += stride) {
    const [x, y, z] = [(rest[i] ?? 0) * side, rest[i + 1] ?? 0, rest[i + 2] ?? 0]
    const s = front - x
    if (s <= 0 || p <= 0) {
      points.set([x * side, y, z], i)
      continue
    }
    // Walk back along the freed foil: it lifts off the pack and curls forward.
    const lift = Math.min(1.15, (s / pack.w) * 1.5)
    const curl = Math.min(2.5, (s / pack.w) * 3.3 * (0.4 + p * 0.6))
    const steps = 8
    let [cx, cy, cz] = [front, 0, 0]
    for (let k = 0; k < steps; k++) {
      const f = (k + 0.5) / steps
      const ds = s / steps
      cx -= ds * Math.cos(lift * f) * Math.cos(curl * f)
      cy += ds * Math.sin(lift * f) * Math.cos(curl * f * 0.5)
      cz += ds * Math.sin(curl * f)
    }
    const h = y - tearY
    points.set([(cx + h * Math.sin(lift) * 0.85) * side, tearY + cy + h * Math.cos(lift), z + cz + h * 0.12], i)
  }
}

/** @internal */
export const createPack = () => {
  const print = makeCanvas(768, 1152)
  const map = textureOf(print.canvas, { isColour: true })
  const mask = makeCanvas(384, 576)
  const maskMap = textureOf(mask.canvas)
  const relief = createRelief()
  const tabPrint = makeCanvas(124, 68)
  const tabMap = textureOf(tabPrint.canvas, { isColour: true })
  const foil = createSurface({ metal: 0.75, rough: 0.3 }, { uPrint: map, uRelief: relief, uMask: maskMap })
  const lining = createSurface({ tint: "#d6d9e0", metal: 0.95, rough: 0.36 }, { uRelief: relief })
  lining.uniforms.uFolds.value = 1
  const tape = createSurface({ metal: 0.2, rough: 0.42, coat: 0.5, glow: 0.35 }, { uPrint: tabMap })
  const front = createSheet(56, -pack.h / 2, tearY, "top", 1)
  const rear = createSheet(24, -pack.h / 2, tearY, "top", -1)
  const top = createSheet(8, tearY, pack.h / 2, "bottom", 1)
  const ribbon = createRibbon()
  const ribbonRest = ribbon.points.slice()
  let topRest = top.shape.points.slice()
  let edge: Edge | null = null
  let bent: { readonly p: number; readonly side: Side } | null = null

  const strip = new Node().add(
    new Mesh(top.shape, foil.paint(), 0),
    new Mesh(top.shape, lining.paint("back"), 0),
    new Mesh(ribbon, tape.paint("both"), 0)
  )
  const body = new Node().add(
    new Mesh(rear.shape, lining.paint("back"), 0),
    new Mesh(front.shape, foil.paint(), 0),
    new Mesh(front.shape, lining.paint("back"), 0)
  )
  const group = new Node().add(body, strip)

  return {
    group,
    strip,
    /** Bends the strip for a tear that has come `p` of the way, 0 to 1, from one side. */
    bend: (p: number, side: Side): void => {
      if (bent?.p === p && bent.side === side) return
      bent = { p, side }
      bendSheet(top.shape, topRest, p, side)
      bendSheet(ribbon, ribbonRest, p, side)
      if (p > 0.001) faceOut(top.shape)
      else faceAlong(top.shape, 1)
      faceOut(ribbon)
      top.shape.touch()
      ribbon.touch()
    },
    setLook: (look: Look): void => {
      printPack(print.context, look)
      map.touch()
      printTab(tabPrint.context, look)
      tabMap.touch()
      relief.press(look)
      const isMasked = printShine(mask.context, look)
      if (isMasked) maskMap.touch()
      foil.set(look, { isFolded: true, isMasked })
      if (look.appearance.print.edge === edge) return
      edge = look.appearance.print.edge
      for (const sheet of [front, rear, top]) sheet.cutTo(edge)
      topRest = top.shape.points.slice()
      bent = null
    },
    /** Light through the ink: 1 in the studio, less as it dims. */
    setLight: (level: number): void => {
      foil.setLight(level)
      tape.setLight(level)
    },
    dispose: (): void => {
      for (const node of [...body.children, ...strip.children]) if (node instanceof Mesh) node.dispose()
      for (const texture of [map, maskMap, tabMap, relief]) texture.dispose()
    }
  }
}
