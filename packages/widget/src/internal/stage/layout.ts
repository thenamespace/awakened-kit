/** Where things stand in the window at each step, and how big. The scene places its objects by it, and the live areas go over them. */
import { card, pack } from "../print/measures.ts"

/** What is on the stage. @internal */
export type Act = "sealed" | "asleep" | "waking" | "naming" | "awake"

/** The size everything in the scene is measured for. */
const frame = { w: 440, h: 660 } as const
/** In a large window it stops growing here. */
const largest = 1.3
const packScale = 1.08
/** @internal */
export const packY = 44
/** Words go this far under the middle. The pack reaches lower than the card. */
const wordsY = { pack: 182, card: 168 } as const
/** What is on the stage reaches this far over the middle. */
const reach = 252
/** The words and the button under them need this much, in pixels, however small the rest is. */
const wordsRoom = 114

/** @internal */
export const poses: Readonly<Record<Act, { readonly y: number; readonly size: number }>> = {
  sealed: { y: 44, size: 352 },
  asleep: { y: 44, size: 352 },
  waking: { y: 30, size: 366 },
  naming: { y: 44, size: 372 },
  awake: { y: 44, size: 372 }
}

/** A place on the stage, in pixels. @internal */
export interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** Where the live areas are. @internal */
export interface Places {
  /** The closed pack, without its tab. */
  readonly pack: Box
  readonly sleeper: Box
  /** The card once it is awake. */
  readonly card: Box
  /** The part with the name, so a real field can be on it. */
  readonly plate: Box
  /** Where words go, down from the top. */
  readonly underPack: number
  readonly underCard: number
}

/** @internal */
export interface Size {
  readonly w: number
  readonly h: number
  /** How much of the height at the bottom is taken by the site's own elements. */
  readonly foot?: number | undefined
}

/** The height that is left for the stage. A site cannot take more than a third. */
const roomOf = ({ foot = 0, h }: Size): number => h - Math.min(foot, h / 3)

/** @internal */
export const unitOf = (size: Size): number => Math.min(size.w / frame.w, roomOf(size) / frame.h, largest)

/** How far everything moves up, in pixels, so the button fits in a low window: a phone on its side, or one with its keyboard open. @internal */
export const liftOf = (size: Size): number => {
  const unit = unitOf(size)
  const room = roomOf(size)
  const missing = wordsRoom - (room / 2 - wordsY.pack * unit)

  return (size.h - room) / 2 + Math.max(0, Math.min(missing, room / 2 - reach * unit))
}

/** @internal */
export const packUnitOf = (size: Size): number => unitOf(size) * packScale

/** @internal */
export const placesIn = (size: Size): Places => {
  const unit = unitOf(size)
  const middle = size.h / 2 - liftOf(size)
  const box = (y: number, w: number, h: number): Box => ({ x: (size.w - w) / 2, y: middle - y - h / 2, w, h })
  const cardBox = ({ size: h, y }: typeof poses[Act]) => box(y * unit, ((h * card.w) / card.h) * unit, h * unit)
  const named = poses.naming
  const plate = ((named.size * card.plate) / card.h) * unit

  return {
    pack: box(packY * unit, pack.w * packUnitOf(size), pack.h * packUnitOf(size)),
    sleeper: cardBox(poses.asleep),
    card: cardBox(poses.awake),
    plate: box((named.y - named.size / 2) * unit + plate / 2, ((named.size * card.w) / card.h) * unit, plate),
    underPack: middle + wordsY.pack * unit,
    underCard: middle + wordsY.card * unit
  }
}
