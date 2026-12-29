/** Recorded sounds, played by hand. They load before they are needed, and nothing plays that a hand or the scene did not cause. */
import type { Cue } from "../../Sound.ts"
import type { Resolved } from "../look/resolve.ts"
import type { Outlet } from "./outlet.ts"
import { type Recording, recordings } from "./recordings.ts"

/** The takes of each cue and how loud each is, in dB. The files are peak-levelled, and the reveal is the loudest. */
const takes: Readonly<Record<Cue, ReadonlyArray<readonly [recording: Recording, level: number]>>> = {
  tap: [["tap1", -14], ["tap2", -14]],
  grab: [["grab", -14]],
  tear: [["foil", -11]],
  rip: [["rip1", -2], ["rip2", -1]],
  slide: [["slide", -7]],
  drop: [["drop", -9]],
  // Each is duller than the one before.
  crack: [["crack1", -5], ["crack2", -4], ["crack3", -3]],
  shell: [["shell", -4]],
  knock: [["knock", -13]],
  shatter: [["shatter", -6]],
  frost: [["frost", -21]],
  melt: [["melt", -5]],
  creak: [["creak1", -14], ["creak2", -17]],
  smash: [["smash", -6]],
  land: [["land", -9]],
  build: [["build", -1.5]],
  eyes: [["eyes", -14]],
  turn: [["whoosh", -8]],
  reveal: [["reveal", 0]],
  key: [["key1", -16], ["key2", -16], ["key3", -16], ["key4", -16]],
  stamp: [["stamp", -2]],
  copy: [["pop1", -14]],
  close: [["pop2", -15]],
  cancel: [["cancel", -17]]
}

/** Where the build is at its loudest, in seconds into the recording. */
const crestAt = 1.33

const buffers = new Map<string, Promise<AudioBuffer | null>>()
let decoder: OfflineAudioContext | null = null

/** A sound that does not load is silence: it is no reason to stop. */
const load = (url: string): Promise<AudioBuffer | null> => {
  const known = buffers.get(url)
  if (known !== undefined) return known
  decoder ??= new OfflineAudioContext(1, 1, 44_100)
  const shared = decoder
  const loading = fetch(url)
    .then((response) => response.ok ? response.arrayBuffer() : Promise.reject(new Error(`${response.status} ${url}`)))
    .then((bytes) => shared.decodeAudioData(bytes))
    .catch(() => null)
  buffers.set(url, loading)

  return loading
}

interface PlayOptions {
  /** Seconds from now. */
  readonly delay?: number
  /** Seconds into the recording. */
  readonly offset?: number
  readonly rate?: number
  /** dB on top of the sound's own level. */
  readonly trim?: number
  /** Seconds. By default to its end. */
  readonly length?: number
  /** Which of its takes, from 0. By default any of them. */
  readonly take?: number
}

/** What gives way under a moving hand: many short pieces of a recording. */
type Rubbed = Extract<Cue, "tear" | "frost">

interface Grain {
  /** Seconds, and how much longer it can be. */
  readonly length: readonly [least: number, more: number]
  /** Milliseconds until the next one, for a hand that is fast, and how much longer that is for one that is slow. */
  readonly gap: readonly [fast: number, slow: number]
  /** How much they differ in dB, and how much louder a fast hand is. */
  readonly uneven: number
  readonly push: number
}

const grains: Readonly<Record<Rubbed, Grain>> = {
  // Foil crackles.
  tear: { length: [0.02, 0.045], gap: [6, 34], uneven: 8, push: 10 },
  // Frost squeaks and scrapes, so its pieces run into each other.
  frost: { length: [0.09, 0.08], gap: [26, 30], uneven: 4, push: 10 }
}

interface Desk {
  readonly context: AudioContext
  readonly master: GainNode
  /** The long, ringing sounds, which step back when somebody speaks. */
  readonly bed: GainNode
}

/** A sound that comes later than this, in milliseconds, belongs to something that is over. */
const late = 160

/** @internal */
export class Player {
  private desk: Desk | null = null
  private readonly ready = new Map<string, AudioBuffer>()
  private readonly outlet: Outlet
  private sound: Resolved["sound"]
  isMuted = false
  private rubSpeed = 0
  private rubLast = 0
  private rubTimer: ReturnType<typeof setTimeout> | undefined
  private rubAt = 0

  constructor(sound: Resolved["sound"], outlet: Outlet) {
    this.sound = sound
    this.outlet = outlet
  }

  configure(sound: Resolved["sound"]): void {
    this.sound = sound
    this.level()
  }

  /** Loads what these cues play on this site: its own sound, ours, or none. */
  prepare(cues: ReadonlyArray<Cue>): Promise<void> {
    return this.load(cues.flatMap((cue) => {
      const own = this.sound.cues[cue]
      if (own === null) return []

      return own === undefined ? takes[cue].map(([recording]) => recordings[recording]()) : [own]
    }))
  }

  /** Loads recordings, so the first time they are played they can be heard at once. */
  async load(urls: ReadonlyArray<string>): Promise<void> {
    if (!this.sound.isOn) return
    await Promise.all(urls.map(async (url) => {
      const buffer = await load(url)
      if (buffer !== null) this.ready.set(url, buffer)
    }))
  }

  /** Has to be called while a tap or a key press is handled: browsers start sound only then. */
  unlock(): void {
    if (this.sound.isOn) this.outlet.open()
  }

  /** What everything is played through, once a press has opened the outlet. */
  private get mixer(): Desk | null {
    const { context } = this.outlet
    if (context === null || context === this.desk?.context) return this.desk
    const limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -5
    limiter.ratio.value = 8
    limiter.attack.value = 0.002
    limiter.release.value = 0.12
    const master = context.createGain()
    master.connect(limiter).connect(context.destination)
    const bed = context.createGain()
    bed.connect(master)
    this.desk = { context, master, bed }
    this.level()

    return this.desk
  }

  setMuted(isMuted: boolean): void {
    this.isMuted = isMuted
    this.level()
  }

  /** Plays one of a cue's takes. The result stops it, with a short fade. */
  play(cue: Cue, options: PlayOptions = {}): () => void {
    const own = this.sound.cues[cue]
    if (own === null) return () => undefined
    const all = takes[cue]
    const [recording, level] = all[options.take ?? Math.floor(Math.random() * all.length)] ?? ["tap1", -14]
    const trim = level + (options.trim ?? 0)
    if (own !== undefined) return this.start(own, { ...options, trim }, cue)
    // Several takes at slightly different speeds, so a repeated sound never repeats exactly.
    const rate = (options.rate ?? 1) * (all.length > 1 ? 0.97 + Math.random() * 0.06 : 1)

    return this.start(recordings[recording](), { ...options, rate, trim }, cue)
  }

  /** One syllable of a voice. */
  note(url: string, level: number, rate: number): void {
    const { mixer } = this
    if (mixer !== null) mixer.bed.gain.setTargetAtTime(0.3, mixer.context.currentTime, 0.1)
    this.start(url, { trim: level, rate }, null)
  }

  /** One long rise: the recording twice, low and slow from the start and then near its own speed, both loudest after `crest` seconds. */
  rise(crest: number): () => void {
    if (typeof this.sound.cues.build === "string") return this.play("build")
    const low = this.play("build", { rate: crestAt / crest, trim: -2 })
    const high = this.play("build", { rate: 0.85, delay: Math.max(0, crest - crestAt / 0.85), trim: -2.5 })

    return () => {
      low()
      high()
    }
  }

  /** Foil or frost giving way at `speed`, about 0 to 1.5. It goes quiet when the hand stops. */
  rub(cue: Rubbed, speed: number): void {
    this.rubSpeed = Math.min(1.5, speed)
    this.rubLast = performance.now()
    if (this.rubTimer === undefined) this.crackle(cue)
  }

  close(): void {
    clearTimeout(this.rubTimer)
    this.rubTimer = undefined
    this.desk = null
  }

  private crackle(cue: Rubbed): void {
    if (performance.now() - this.rubLast > 90 || this.rubSpeed < 0.02) {
      this.rubTimer = undefined
      return
    }
    const { gap: [fast, slow], length: [least, more], push: louder, uneven } = grains[cue]
    const push = Math.min(1, this.rubSpeed)
    this.rubAt += 0.05 + Math.random() * 0.11
    this.play(cue, {
      offset: this.rubAt,
      rate: 0.9 + Math.random() * 0.24 + push * 0.08,
      trim: push * louder + (Math.random() - 0.5) * uneven,
      length: least + Math.random() * more
    })
    this.rubTimer = setTimeout(() => this.crackle(cue), fast + (1 - push) * slow * Math.random() + Math.random() * 14)
  }

  private level(): void {
    if (this.desk === null) return
    const { context, master } = this.desk
    const volume = this.isMuted || !this.sound.isOn ? 0 : Math.min(1, Math.max(0, this.sound.volume))
    master.gain.setTargetAtTime(volume, context.currentTime, 0.02)
  }

  private start(
    url: string,
    { delay = 0, length, offset = 0, rate = 1, trim = 0 }: PlayOptions,
    cue: Cue | null
  ): () => void {
    const buffer = this.ready.get(url)
    const { mixer } = this
    if (mixer === null || buffer === undefined || !this.sound.isOn) return () => undefined
    const { bed, context, master } = mixer
    if (context.state !== "running") {
      // Its clock stands still, so everything played now would be heard at once when it starts.
      const asked = performance.now()
      let stop = () => undefined as void
      void context.resume().then(() => {
        if (performance.now() - asked < late) {
          stop = this.start(url, { delay, offset, rate, trim, ...(length === undefined ? {} : { length }) }, cue)
        }
      })
      return () => stop()
    }
    const source = context.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = rate
    const gain = context.createGain()
    const level = 10 ** (trim / 20)
    const at = context.currentTime + delay
    gain.gain.value = level
    const isRinging = cue === "reveal" || cue === "stamp"
    if (isRinging) {
      bed.gain.cancelScheduledValues(context.currentTime)
      bed.gain.setValueAtTime(1, context.currentTime)
    }
    source.connect(gain).connect(isRinging ? bed : master)
    if (length === undefined) source.start(at, offset)
    else {
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(level, at + 0.003)
      gain.gain.setValueAtTime(level, at + length * 0.6)
      gain.gain.linearRampToValueAtTime(0, at + length)
      source.start(at, offset % Math.max(0.01, buffer.duration - 0.1), length * rate + 0.02)
    }

    return () => {
      gain.gain.cancelScheduledValues(context.currentTime)
      gain.gain.setTargetAtTime(0, context.currentTime, 0.02)
      source.stop(context.currentTime + 0.12)
    }
  }
}
