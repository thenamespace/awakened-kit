/** A voice made of one instrument: a note for each syllable, a rest at each comma, and a fall at the end. */
import { type Voice, voices } from "../../Sound.ts"
import type { Player } from "./player.ts"

/** The recordings of each instrument, and the levels in dB that bring them to one loudness. */
const instruments = {
  bassoon: { level: -12, notes: ["v-bassoon1", "v-bassoon2", "v-bassoon3"] },
  oboe: { level: -11, notes: ["v-oboe1", "v-oboe2", "v-oboe3"] },
  clarinet: { level: -15.5, notes: ["v-clarinet1", "v-clarinet2", "v-clarinet3"] },
  harp: { level: -9.5, notes: ["v-harp1", "v-harp2", "v-harp3"] },
  cello: { level: -12, notes: ["v-cello1", "v-cello2", "v-cello3"] },
  marimba: { level: -13.5, notes: ["v-marimba1", "v-marimba2", "v-marimba3"] },
  xylophone: { level: -10.5, notes: ["v-xylo1", "v-xylo2", "v-xylo3"] },
  viola: { level: -10.5, notes: ["v-viola1", "v-viola2", "v-viola3"] }
} as const satisfies Record<Voice, unknown>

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

/** The instrument a token speaks with. It keeps it. @internal */
export const voiceOf = (seed: number): Voice => voices[seed % voices.length] ?? "harp"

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
        const { level, notes } = instruments[voice]
        const note = notes[isLast ? 0 : Math.floor(Math.random() * notes.length)] ?? notes[0]
        player.note(note, level - Math.random() * 3, 0.98 + Math.random() * 0.04)
      }
      onSyllable(said, isLast)
    }, at * 1000)
  )

  return () => {
    for (const timer of timers) clearTimeout(timer)
  }
}
