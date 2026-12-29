/** Where things stand in the window at each step, and how big. The scene places its objects by it, and the live areas go over them. */
import type { Look } from "../look/look.ts"

/** What is on the stage. @internal */
export type Act = "sealed" | "asleep" | "waking" | "naming" | "awake"

/** The size everything in the scene is measured for. */
const frame = { w: 440, h: 660 } as const
/** In a large window it stops growing here. */
const largest = 1.3
/** Words go this far under the middle. What is still closed reaches lower than who is awake. */
const wordsY = { closed: 182, awake: 168 } as const
/** What is on the stage reaches this far over the middle. */
const reach = 252
/** The words and the button under them need this much, in pixels, however small the rest is. */
const wordsRoom = 114

/** A place on the stage, in pixels. @internal */
export interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** A place on the stage, and how tall a thing is there. @internal */
export interface Spot {
  readonly x: number
  readonly y: number
  readonly h: number
}

/** How a name is set in the field over it, in pixels. @internal */
export interface Writing {
  readonly size: number
  readonly tracking: number
  readonly align: "left" | "center"
  /** From the sides, and up from the lower edge. */
  readonly aside: number
  readonly under: number
}

/** Where the live areas are. @internal */
export interface Places {
  /** What is opened, before it is. */
  readonly closed: Box
  /** Who woke, and what they turn with. */
  readonly awake: Box
  /** The part with the name, so a real field can be on it. */
  readonly plate: Box
  readonly writing: (look: Look, name: string) => Writing
  /** A line on the back, counted from the first of so many. */
  readonly fact: (index: number, count: number) => Box
  /** The point that turns it round. */
  readonly flip: { readonly x: number; readonly y: number }
  /** Where words go, down from the top. */
  readonly underClosed: number
  readonly underAwake: number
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
  const missing = wordsRoom - (room / 2 - wordsY.closed * unit)

  return (size.h - room) / 2 + Math.max(0, Math.min(missing, room / 2 - reach * unit))
}

/** A box around the middle of the stage. `y` is how far its own middle is over that. @internal */
export const boxIn = (size: Size, y: number, w: number, h: number): Box => ({
  x: (size.w - w) / 2,
  y: size.h / 2 - liftOf(size) - y - h / 2,
  w,
  h
})

/** @internal */
export const wordsIn = (size: Size): Pick<Places, "underAwake" | "underClosed"> => {
  const middle = size.h / 2 - liftOf(size)
  const unit = unitOf(size)

  return { underClosed: middle + wordsY.closed * unit, underAwake: middle + wordsY.awake * unit }
}
