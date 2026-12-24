/**
 * The foil pack. Its top strip is a separate sheet whose columns bend around the point the tear has reached, so the foil peels off under
 * the finger.
 */
import * as THREE from "three"

import type { Print } from "../../Appearance.ts"
import { makeCanvas } from "../look/canvas.ts"
import type { Look } from "../look/look.ts"
import { pack } from "../print/measures.ts"
import { printPack, printShine, printTab } from "../print/pack.ts"
import { reliefOf } from "./relief.ts"
import { mix, smooth } from "./spring.ts"
import { createSurface, maskPixels } from "./surface.ts"
import { textureOf } from "./textures.ts"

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

/** Normals from the pack's own curve. Two sheets that meet share them, so no edge shows until it is torn. */
const smoothNormals = (geometry: THREE.BufferGeometry, facing: Side) => {
  const normal = geometry.getAttribute("normal")
  const uv = geometry.getAttribute("uv")
  const e = 0.004
  for (let i = 0; i < normal.count; i++) {
    const u = Math.min(1 - e, Math.max(e, uv.getX(i)))
    const v = uv.getY(i)
    const x = (-facing * (bulge(u + e, v) - bulge(u - e, v))) / (2 * e * pack.w)
    const y = (-facing * (bulge(u, v + e) - bulge(u, v - e))) / (2 * e * pack.h)
    const n = Math.hypot(x, y, 1)
    normal.setXYZ(i, x / n, y / n, 1 / n)
  }
  normal.needsUpdate = true
}

interface Sheet {
  readonly geometry: THREE.PlaneGeometry
  readonly shape: (edge: Edge) => void
}

const createSheet = (rows: number, from: number, to: number, tornAt: "top" | "bottom", facing: Side): Sheet => {
  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows)
  const flat = Float32Array.from(geometry.getAttribute("position").array)

  return {
    geometry,
    shape: (edge) => {
      const at = geometry.getAttribute("position")
      const uv = geometry.getAttribute("uv")
      for (let i = 0; i < at.count; i++) {
        const u = (flat[i * 3] ?? 0) + 0.5
        const t = (flat[i * 3 + 1] ?? 0) + 0.5
        const [isTorn, isSealed] = tornAt === "top" ? [t > 0.999, t < 0.001] : [t < 0.001, t > 0.999]
        const y = mix(from, to, t) + (isTorn ? ragged(u) : 0) +
          (isSealed ? cut[edge](u) * (tornAt === "bottom" ? 1 : -1) : 0)
        const v = y / pack.h + 0.5
        at.setXYZ(i, (u - 0.5) * pack.w, y, facing * bulge(u, v))
        uv.setXY(i, u, v)
      }
      at.needsUpdate = true
      uv.needsUpdate = true
      smoothNormals(geometry, facing)
    }
  }
}

/** A short ribbon with a round end. */
const createRibbon = (): THREE.BufferGeometry => {
  const geometry = new THREE.PlaneGeometry(1, 1, 24, 2)
  const at = geometry.getAttribute("position")
  const round = tab.h * 0.42
  for (let i = 0; i < at.count; i++) {
    const along = (at.getX(i) + 0.5) * (tab.w + tab.tuck)
    const inset = along < round ? round - Math.sqrt(round ** 2 - (round - along) ** 2) : 0
    at.setXYZ(i, along - pack.w / 2 - tab.w, tearY + tab.h / 2 + at.getY(i) * (tab.h - inset * 2), -0.5)
  }

  return geometry
}

/** Bends a sheet for a tear that has come `p` of the way. */
const bendSheet = (geometry: THREE.BufferGeometry, rest: Float32Array, p: number, side: Side) => {
  const at = geometry.getAttribute("position")
  const front = (p - 0.5) * pack.w
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [(rest[i * 3] ?? 0) * side, rest[i * 3 + 1] ?? 0, rest[i * 3 + 2] ?? 0]
    const s = front - x
    if (s <= 0 || p <= 0) {
      at.setXYZ(i, x * side, y, z)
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
    at.setXYZ(i, (cx + h * Math.sin(lift) * 0.85) * side, tearY + cy + h * Math.cos(lift), z + cz + h * 0.12)
  }
  at.needsUpdate = true
}

/** @internal */
export const createPack = () => {
  const print = makeCanvas(768, 1152)
  const map = textureOf(print.canvas, true)
  const mask = makeCanvas(384, 576, { willReadFrequently: true })
  const maskMap = textureOf(mask.canvas, false)
  const foil = createSurface(map, null)
  const lining = new THREE.MeshStandardMaterial({
    color: 0xd6d9e0,
    metalness: 0.95,
    roughness: 0.36,
    side: THREE.BackSide,
    transparent: true
  })
  const front = createSheet(56, -pack.h / 2, tearY, "top", 1)
  const rear = createSheet(24, -pack.h / 2, tearY, "top", -1)
  const top = createSheet(8, tearY, pack.h / 2, "bottom", 1)
  const tabPrint = makeCanvas(124, 68)
  const tabMap = textureOf(tabPrint.canvas, true)
  const tabMaterial = new THREE.MeshPhysicalMaterial({
    map: tabMap,
    metalness: 0.2,
    roughness: 0.42,
    clearcoat: 0.5,
    emissive: 0xffffff,
    emissiveMap: tabMap,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
    transparent: true
  })
  const ribbon = createRibbon()
  const ribbonRest = Float32Array.from(ribbon.getAttribute("position").array)
  let topRest = new Float32Array()
  let edge: Edge | null = null
  let relief: THREE.Texture | null = null

  const group = new THREE.Group()
  const strip = new THREE.Group()
  const body = new THREE.Group()
  body.add(
    new THREE.Mesh(rear.geometry, lining),
    new THREE.Mesh(front.geometry, foil.material),
    new THREE.Mesh(front.geometry, lining)
  )
  strip.add(
    new THREE.Mesh(top.geometry, foil.material),
    new THREE.Mesh(top.geometry, lining),
    new THREE.Mesh(ribbon, tabMaterial)
  )
  group.add(body, strip)
  for (const mesh of [...body.children, ...strip.children]) mesh.frustumCulled = false

  return {
    group,
    strip,
    /** Bends the strip for a tear that has come `p` of the way, 0 to 1, from one side. */
    bend: (p: number, side: Side): void => {
      bendSheet(top.geometry, topRest, p, side)
      bendSheet(ribbon, ribbonRest, p, side)
      if (p > 0.001) top.geometry.computeVertexNormals()
      else smoothNormals(top.geometry, 1)
      ribbon.computeVertexNormals()
    },
    setLook: (look: Look): void => {
      printPack(print.context, look)
      map.needsUpdate = true
      printTab(tabPrint.context, look)
      tabMap.needsUpdate = true
      relief?.dispose()
      relief = reliefOf(look)
      foil.material.normalMap = relief
      lining.normalMap = relief
      lining.needsUpdate = true
      const isPartial = printShine(mask.context, look)
      if (isPartial) {
        maskPixels(mask.context, look)
        maskMap.needsUpdate = true
      }
      foil.set(look, { mask: isPartial ? maskMap : null })
      if (look.appearance.print.edge === edge) return
      edge = look.appearance.print.edge
      for (const sheet of [front, rear, top]) sheet.shape(edge)
      topRest = Float32Array.from(top.geometry.getAttribute("position").array)
    },
    /** Light through the ink: 1 in the studio, less as it dims. */
    setLight: (level: number): void => {
      foil.setLight(level)
      tabMaterial.emissiveIntensity = 0.35 * level
    },
    dispose: (): void => {
      for (const texture of [map, maskMap, tabMap, relief]) texture?.dispose()
    }
  }
}
