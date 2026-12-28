/** A voice made of one instrument: a note for each syllable, a rest at each comma, and a fall at the end. */
import { type Voice, voices } from "../../Sound.ts"
import { type Look, voiceSeedOf } from "../look/look.ts"
import type { Player } from "./player.ts"

/**
 * The recordings of each instrument, and the level in dB that brings them all to one loudness. An NFT speaks with one, so each is a file of
 * its own: a bundler may put recordings this short in the code.
 */
const instruments: Readonly<
  Record<Voice, { readonly level: number; readonly load: () => Promise<{ readonly notes: ReadonlyArray<string> }> }>
> = {
  bassoon: { level: -12, load: () => import("./voices/bassoon.ts") },
  oboe: { level: -11, load: () => import("./voices/oboe.ts") },
  clarinet: { level: -15.5, load: () => import("./voices/clarinet.ts") },
  harp: { level: -9.5, load: () => import("./voices/harp.ts") },
  cello: { level: -12, load: () => import("./voices/cello.ts") },
  marimba: { level: -13.5, load: () => import("./voices/marimba.ts") },
  xylophone: { level: -10.5, load: () => import("./voices/xylophone.ts") },
  viola: { level: -10.5, load: () => import("./voices/viola.ts") }
}

const notes = new Map<Voice, ReadonlyArray<string>>()

/** Loads what an instrument plays. Without it a character says nothing aloud, which is no reason to stop. @internal */
export const learn = async (player: Player, voice: Voice): Promise<void> => {
  const loaded = await instruments[voice].load().catch(() => null)
  if (loaded === null) return
  notes.set(voice, loaded.notes)
  await player.load(loaded.notes)
}

const beat = 0.122

interface Syllable {
  /** Seconds from the start. */
  readonly at: number
  /** How many characters of the text have been said by then. */
  readonly said: number
}

/** Where the syllables fall. A run of vowels counts as one, and a word without any still takes a beat. */
const syllablesOf = (text: string): ReadonlyArray<Syllable> => {
  const found: Array<Syllable> = []
  let at = 0
  for (const match of text.matchAll(/\S+/gu)) {
    const [word] = match
    const vowels = word.toLowerCase().replace(/([^aeiouy])e\b/gu, "$1").match(/[aeiouy]+/gu) ?? []
    const count = Math.max(1, vowels.length)
    for (let i = 1; i <= count; i++) {
      found.push({ at, said: match.index + Math.round((word.length * i) / count) })
      at += beat
    }
    if (/[.!?]["']?$/u.test(word)) at += 0.24
    else if (word.endsWith(",")) at += 0.14
  }

  return found
}

/** The instrument an NFT speaks with, or `null` when it says nothing aloud. By its token, it keeps the same one. @internal */
export const voiceFor = (look: Look): Voice | null => {
  const { voice } = look.appearance.sound

  return voice === "token" ? voices[voiceSeedOf(look) % voices.length] ?? "harp" : voice
}

/** Says a line. `onSyllable` lets the words out with the notes. The result stops it. @internal */
export const speak = (
  player: Player,
  text: string,
  voice: Voice | null,
  onSyllable: (said: number, isLast: boolean) => void
): () => void => {
  const syllables = syllablesOf(text)
  const timers = syllables.map(({ at, said }, index) =>
    setTimeout(() => {
      const isLast = index === syllables.length - 1
      if (voice !== null) {
        const known = notes.get(voice) ?? []
        const note = known[isLast ? 0 : Math.floor(Math.random() * known.length)]
        if (note !== undefined) {
          player.note(note, instruments[voice].level - Math.random() * 3, 0.98 + Math.random() * 0.04)
        }
      }
      onSyllable(said, isLast)
    }, at * 1000)
  )

  return () => {
    for (const timer of timers) clearTimeout(timer)
  }
}
