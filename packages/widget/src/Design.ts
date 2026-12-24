/**
 * Designs a look for an NFT from its picture, and learns what you like.
 *
 * **Details**
 *
 * - It looks at the picture: its colours, whether it is pixel art, a drawing or a painting, how much is going on in it, and whether somebody
 *   can be lifted out of it.
 * - It tries every combination of its colours, patterns, materials and lights, about 27,000, prints the best ones, and ranks them.
 * - It runs in the visitor's browser and asks no server. The same NFT always gets the same design.
 * - `preset: "auto"` uses the best one. What you set yourself stays as you set it.
 *
 * **Example** (Learning from a choice)
 *
 * ```ts import.meta.vitest
 * import { Design } from "@awakened-fun/widget"
 *
 * const calm = { appearance: {}, score: 1, marks: { "motif:rays": 1 } }
 * const loud = { appearance: {}, score: 1, marks: { "motif:sunburst": 1 } }
 * const taste = Design.learn({}, calm, loud)
 *
 * taste["motif:rays"]! > 0 // => true
 * taste["motif:sunburst"]! < 0 // => true
 * ```
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { Appearance } from "./Appearance.ts"
import { artworkOf } from "./internal/look/look.ts"
import type { OwnedNft } from "./OwnedNft.ts"

/**
 * What somebody likes, by name: above 0 for more of it, and below 0 for less. It is plain data, so it can be JSON.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Taste = Readonly<Record<string, number>>

/**
 * A look that was designed for one NFT.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Design {
  readonly appearance: Appearance
  /** Higher is better. It can only be compared with others for the same NFT and the same taste. */
  readonly score: number
  /** What the score is made of. */
  readonly marks: Readonly<Record<string, number>>
}

/**
 * The best looks for an NFT, the best first and each unlike the others.
 *
 * **Example** (Four looks to choose from)
 *
 * ```ts
 * import { Design } from "@awakened-fun/widget"
 *
 * const [best, ...others] = await Design.suggest(nft, { count: 4 })
 * button.appearance = best.appearance
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const suggest = async (
  nft: OwnedNft,
  options: {
    /**
     * How many.
     *
     * @default 6
     */
    readonly count?: number | undefined
    /** What the site has decided already. Its `taste` counts too. */
    readonly appearance?: Appearance | undefined
  } = {}
): Promise<ReadonlyArray<Design>> => {
  const { appearance = {}, count = 6 } = options
  const [artwork, { design }] = await Promise.all([artworkOf(nft), import("./internal/design/designer.ts")])

  return design(nft, artwork, appearance, Math.max(1, Math.min(24, Math.round(count))))
}

// How fast it learns, and how far it can go from where it began.
const pace = 0.35
const farthest = 2

/**
 * Learns from a choice: somebody liked `chosen` better than `other`. It learns more from a choice it did not expect.
 *
 * @stability unstable
 * @category transforming
 * @since 0.1.0
 */
export const learn = (taste: Taste, chosen: Design, other: Design): Taste => {
  const expected = 1 / (1 + Math.exp(other.score - chosen.score))
  const names = new Set([...Object.keys(chosen.marks), ...Object.keys(other.marks)])
  const next: Record<string, number> = { ...taste }
  for (const name of names) {
    // Chance is what the two differ in without a reason.
    if (name === "chance") continue
    const apart = (chosen.marks[name] ?? 0) - (other.marks[name] ?? 0)
    if (apart === 0) continue
    const weight = (next[name] ?? 0) + pace * (1 - expected) * apart
    next[name] = Math.round(Math.max(-farthest, Math.min(farthest, weight)) * 1000) / 1000
  }

  return next
}
