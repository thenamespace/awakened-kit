/**
 * Where the recordings of the cues are. Each is a link of its own, because bundlers only find files that are written out.
 */

/** @internal */
export const recordings = {
  build: () => new URL("../../../assets/sounds/build.mp3", import.meta.url).href,
  cancel: () => new URL("../../../assets/sounds/cancel.mp3", import.meta.url).href,
  crack1: () => new URL("../../../assets/sounds/crack1.mp3", import.meta.url).href,
  crack2: () => new URL("../../../assets/sounds/crack2.mp3", import.meta.url).href,
  crack3: () => new URL("../../../assets/sounds/crack3.mp3", import.meta.url).href,
  creak1: () => new URL("../../../assets/sounds/creak1.mp3", import.meta.url).href,
  creak2: () => new URL("../../../assets/sounds/creak2.mp3", import.meta.url).href,
  drop: () => new URL("../../../assets/sounds/drop.mp3", import.meta.url).href,
  eyes: () => new URL("../../../assets/sounds/eyes.mp3", import.meta.url).href,
  foil: () => new URL("../../../assets/sounds/foil.mp3", import.meta.url).href,
  frost: () => new URL("../../../assets/sounds/frost.mp3", import.meta.url).href,
  grab: () => new URL("../../../assets/sounds/grab.mp3", import.meta.url).href,
  key1: () => new URL("../../../assets/sounds/key1.mp3", import.meta.url).href,
  key2: () => new URL("../../../assets/sounds/key2.mp3", import.meta.url).href,
  key3: () => new URL("../../../assets/sounds/key3.mp3", import.meta.url).href,
  key4: () => new URL("../../../assets/sounds/key4.mp3", import.meta.url).href,
  knock: () => new URL("../../../assets/sounds/knock.mp3", import.meta.url).href,
  land: () => new URL("../../../assets/sounds/land.mp3", import.meta.url).href,
  melt: () => new URL("../../../assets/sounds/melt.mp3", import.meta.url).href,
  pop1: () => new URL("../../../assets/sounds/pop1.mp3", import.meta.url).href,
  pop2: () => new URL("../../../assets/sounds/pop2.mp3", import.meta.url).href,
  reveal: () => new URL("../../../assets/sounds/reveal.mp3", import.meta.url).href,
  rip1: () => new URL("../../../assets/sounds/rip1.mp3", import.meta.url).href,
  rip2: () => new URL("../../../assets/sounds/rip2.mp3", import.meta.url).href,
  shatter: () => new URL("../../../assets/sounds/shatter.mp3", import.meta.url).href,
  shell: () => new URL("../../../assets/sounds/shell.mp3", import.meta.url).href,
  slide: () => new URL("../../../assets/sounds/slide.mp3", import.meta.url).href,
  smash: () => new URL("../../../assets/sounds/smash.mp3", import.meta.url).href,
  stamp: () => new URL("../../../assets/sounds/stamp.mp3", import.meta.url).href,
  tap1: () => new URL("../../../assets/sounds/tap1.mp3", import.meta.url).href,
  tap2: () => new URL("../../../assets/sounds/tap2.mp3", import.meta.url).href,
  whoosh: () => new URL("../../../assets/sounds/whoosh.mp3", import.meta.url).href
} as const

/** @internal */
export type Recording = keyof typeof recordings
