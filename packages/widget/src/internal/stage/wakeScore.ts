/**
 * The wake, written down: when things happen, in seconds from the wallet's yes, and how each light moves between them. It is one rise.
 * Nothing goes down before the burst: what the build gives off is drawn back into the card, the eyes open in it, and the turn lets it
 * all out.
 */
import { bezier, track } from "./timeline.ts"

/** @internal */
export const beats = {
  eyes: 1.4,
  crouch: 2,
  flip: 2.45,
  burst: 2.64,
  land: 2.95,
  gaze: 3.2,
  end: 3.85
} as const

/** When rings of light leave the card while it builds. @internal */
export const rings = [0.05, 0.6, 1.05, 1.4] as const

/** @internal */
export const score = {
  /** The dark coming down over the page. It comes once and stays. */
  night: track([0, 0], [0.6, 1]),
  /** How strong the light around the card is. */
  charge: track([0, 0.06], [1.9, 1]),
  /** 0: the light streams out. 1: it is all being drawn in. */
  gather: track([1.3, 0], [2.4, 1]),
  /** The line around the card's edge, from its foot to its top. */
  rim: track([0.05, 0], [1.75, 1]),
  /** The lids strain, then part in one movement. */
  lids: track([0, 0], [1.25, 0.21], [2.15, 1]),
  glow: track([0, 0.05], [1.35, 0.72], [2.15, 1.15], [beats.burst, 1.7]),
  flare: track([1.6, 0], [2.2, 0.75], [beats.burst, 1.5]),
  tremble: track([0.5, 0], [2.3, 1.5], [2.5, 0]),
  /** The card's size, against its size while waking. It swells, then draws itself in to turn. */
  swell: track([0, 0], [1.6, 1]),
  drawIn: track([1.6, 0], [beats.flip + 0.05, 1]),
  /** The turn, on from the wind-up without a stop. The card is edge-on at the burst. */
  turn: bezier(0.45, 0, 0.2, 1)
} as const
