/**
 * Where the recordings are. Each is a link of its own, because bundlers only find files that are written out.
 */

/** @internal */
export const recordings = {
  build: () => new URL("../../../assets/sounds/build.mp3", import.meta.url).href,
  cancel: () => new URL("../../../assets/sounds/cancel.mp3", import.meta.url).href,
  drop: () => new URL("../../../assets/sounds/drop.mp3", import.meta.url).href,
  eyes: () => new URL("../../../assets/sounds/eyes.mp3", import.meta.url).href,
  foil: () => new URL("../../../assets/sounds/foil.mp3", import.meta.url).href,
  grab: () => new URL("../../../assets/sounds/grab.mp3", import.meta.url).href,
  key1: () => new URL("../../../assets/sounds/key1.mp3", import.meta.url).href,
  key2: () => new URL("../../../assets/sounds/key2.mp3", import.meta.url).href,
  key3: () => new URL("../../../assets/sounds/key3.mp3", import.meta.url).href,
  key4: () => new URL("../../../assets/sounds/key4.mp3", import.meta.url).href,
  land: () => new URL("../../../assets/sounds/land.mp3", import.meta.url).href,
  pop1: () => new URL("../../../assets/sounds/pop1.mp3", import.meta.url).href,
  pop2: () => new URL("../../../assets/sounds/pop2.mp3", import.meta.url).href,
  reveal: () => new URL("../../../assets/sounds/reveal.mp3", import.meta.url).href,
  rip1: () => new URL("../../../assets/sounds/rip1.mp3", import.meta.url).href,
  rip2: () => new URL("../../../assets/sounds/rip2.mp3", import.meta.url).href,
  slide: () => new URL("../../../assets/sounds/slide.mp3", import.meta.url).href,
  stamp: () => new URL("../../../assets/sounds/stamp.mp3", import.meta.url).href,
  tap1: () => new URL("../../../assets/sounds/tap1.mp3", import.meta.url).href,
  tap2: () => new URL("../../../assets/sounds/tap2.mp3", import.meta.url).href,
  "v-bassoon1": () => new URL("../../../assets/sounds/v-bassoon1.mp3", import.meta.url).href,
  "v-bassoon2": () => new URL("../../../assets/sounds/v-bassoon2.mp3", import.meta.url).href,
  "v-bassoon3": () => new URL("../../../assets/sounds/v-bassoon3.mp3", import.meta.url).href,
  "v-cello1": () => new URL("../../../assets/sounds/v-cello1.mp3", import.meta.url).href,
  "v-cello2": () => new URL("../../../assets/sounds/v-cello2.mp3", import.meta.url).href,
  "v-cello3": () => new URL("../../../assets/sounds/v-cello3.mp3", import.meta.url).href,
  "v-clarinet1": () => new URL("../../../assets/sounds/v-clarinet1.mp3", import.meta.url).href,
  "v-clarinet2": () => new URL("../../../assets/sounds/v-clarinet2.mp3", import.meta.url).href,
  "v-clarinet3": () => new URL("../../../assets/sounds/v-clarinet3.mp3", import.meta.url).href,
  "v-harp1": () => new URL("../../../assets/sounds/v-harp1.mp3", import.meta.url).href,
  "v-harp2": () => new URL("../../../assets/sounds/v-harp2.mp3", import.meta.url).href,
  "v-harp3": () => new URL("../../../assets/sounds/v-harp3.mp3", import.meta.url).href,
  "v-marimba1": () => new URL("../../../assets/sounds/v-marimba1.mp3", import.meta.url).href,
  "v-marimba2": () => new URL("../../../assets/sounds/v-marimba2.mp3", import.meta.url).href,
  "v-marimba3": () => new URL("../../../assets/sounds/v-marimba3.mp3", import.meta.url).href,
  "v-oboe1": () => new URL("../../../assets/sounds/v-oboe1.mp3", import.meta.url).href,
  "v-oboe2": () => new URL("../../../assets/sounds/v-oboe2.mp3", import.meta.url).href,
  "v-oboe3": () => new URL("../../../assets/sounds/v-oboe3.mp3", import.meta.url).href,
  "v-viola1": () => new URL("../../../assets/sounds/v-viola1.mp3", import.meta.url).href,
  "v-viola2": () => new URL("../../../assets/sounds/v-viola2.mp3", import.meta.url).href,
  "v-viola3": () => new URL("../../../assets/sounds/v-viola3.mp3", import.meta.url).href,
  "v-xylo1": () => new URL("../../../assets/sounds/v-xylo1.mp3", import.meta.url).href,
  "v-xylo2": () => new URL("../../../assets/sounds/v-xylo2.mp3", import.meta.url).href,
  "v-xylo3": () => new URL("../../../assets/sounds/v-xylo3.mp3", import.meta.url).href,
  whoosh: () => new URL("../../../assets/sounds/whoosh.mp3", import.meta.url).href
} as const

/** @internal */
export type Recording = keyof typeof recordings
