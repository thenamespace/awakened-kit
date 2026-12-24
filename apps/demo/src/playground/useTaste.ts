import type { Design } from "@awakened-fun/widget"
import { useCallback, useEffect, useState } from "react"

const key = "awakened-demo-taste"

export interface Learned {
  readonly taste: Design.Taste
  /** How many choices it comes from. */
  readonly choices: number
}

const nothing: Learned = { taste: {}, choices: 0 }

const read = (): Learned => {
  try {
    return { ...nothing, ...JSON.parse(localStorage.getItem(key) ?? "{}") }
  } catch {
    // A browser can refuse storage, and then it learns for this visit only.
    return nothing
  }
}

/** What somebody likes, kept in this browser. */
export const useTaste = (): readonly [learned: Learned, set: (learned: Learned) => void, forget: () => void] => {
  const [learned, set] = useState(read)

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(learned))
    } catch {
      // See `read`.
    }
  }, [learned])

  return [learned, set, useCallback(() => set(nothing), [])]
}
