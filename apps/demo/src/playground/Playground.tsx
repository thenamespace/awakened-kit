import { type Actions, type Appearance, Design, type OwnedNft, Preset } from "@awakened-fun/widget"
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react"

import { idOf } from "../nfts/idOf.ts"
import { popular } from "../nfts/popular.ts"
import { appearanceOf, changeLook, forgetLook, lookOf, type Looks, replaceLook } from "./looks.ts"
import { type Answers, pretendActions } from "./pretendActions.ts"
import { type Learned, useTaste } from "./useTaste.ts"

/** How many NFTs the visitor has. */
export const holdings = ["1", "4", "12", "all"] as const
export type Holding = typeof holdings[number]

interface Playground {
  /** What the widget gets: every look at once. */
  readonly appearance: ReturnType<typeof appearanceOf>
  readonly looks: Looks
  /** The look that is being changed: this NFT's, or everyone's. */
  readonly look: Appearance.Appearance
  /** What that look starts from: its preset, or the design that was made for this NFT. */
  readonly under: Appearance.Appearance
  readonly scope: "one" | "all"
  readonly setScope: (scope: "one" | "all") => void
  readonly change: (over: Appearance.Appearance) => void
  /** Starts again from a preset or a design. The button, the page, the sound, the words and how to share stay as they are. */
  readonly startFrom: (look: Appearance.Appearance) => void
  readonly replace: (look: Appearance.Appearance) => void
  readonly hasOwn: (nft: OwnedNft.OwnedNft) => boolean
  readonly forgetOwn: () => void
  /** Gives everyone the look of this NFT. */
  readonly useForAll: () => void
  /** Lets the widget design a look for each NFT. */
  readonly designAll: () => void
  /** Every NFT to choose from. */
  readonly nfts: ReadonlyArray<OwnedNft.OwnedNft>
  /** The ones the visitor has. */
  readonly owned: ReadonlyArray<OwnedNft.OwnedNft>
  readonly holding: Holding
  readonly hold: (holding: Holding) => void
  readonly nft: OwnedNft.OwnedNft
  readonly choose: (nft: OwnedNft.OwnedNft) => void
  readonly learned: Learned
  readonly learn: (chosen: Design.Design, other: Design.Design) => void
  readonly forgetTaste: () => void
  readonly answers: Answers
  readonly answer: (over: Partial<Answers>) => void
  readonly actions: Actions.Actions
}

const Context = createContext<Playground | null>(null)

/** The design an `auto` look has for an NFT, once it is made. */
const useDesigned = (nft: OwnedNft.OwnedNft, look: Appearance.Appearance): Appearance.Appearance | null => {
  const [made, setMade] = useState<{ readonly id: string; readonly appearance: Appearance.Appearance } | null>(null)
  const id = idOf(nft)

  useEffect(() => {
    if (look.preset !== "auto") return
    let isWanted = true
    void Design.suggest(nft, { count: 1, appearance: look }).then(([best]) => {
      if (isWanted && best !== undefined) setMade({ id, appearance: best.appearance })
    })

    return () => {
      isWanted = false
    }
  }, [id, look, nft])

  return made?.id === id ? made.appearance : null
}

export const PlaygroundProvider = ({ children }: { readonly children: ReactNode }) => {
  const [looks, setLooks] = useState<Looks>({ site: {}, own: {} })
  const [scope, setScope] = useState<"one" | "all">("one")
  const [added, setAdded] = useState<ReadonlyArray<OwnedNft.OwnedNft>>([])
  const [chosen, setChosen] = useState<OwnedNft.OwnedNft | null>(null)
  const [holding, hold] = useState<Holding>("12")
  const [answers, setAnswers] = useState<Answers>({ connect: "yes", awaken: "yes", name: "yes", hasNames: true })
  const [learned, setLearned, forgetTaste] = useTaste()

  const nfts = useMemo(() => [...added, ...popular], [added])
  const nft = chosen ?? nfts[0]
  if (nft === undefined) throw new Error("There are always popular ones.")
  const id = idOf(nft)
  const whose = scope === "one" ? id : null
  const look = useMemo(() => lookOf(looks, whose), [looks, whose])
  const designed = useDesigned(nft, look)
  const appearance = useMemo(() => appearanceOf(looks), [looks])
  const actions = useMemo(() => pretendActions(answers), [answers])
  const owned = useMemo(() => {
    if (holding === "all") return nfts
    const first = nfts.slice(0, Number(holding))

    return first.some((one) => idOf(one) === id) ? first : [...first.slice(0, -1), nft]
  }, [holding, id, nft, nfts])

  const value = useMemo((): Playground => {
    const { preset = "classic" } = look

    return {
      appearance,
      looks,
      look,
      under: preset === "auto" ? designed ?? {} : Preset.presets[preset],
      scope,
      setScope,
      change: (over) => setLooks((before) => changeLook(before, whose, over)),
      startFrom: (next) =>
        setLooks((before) => {
          const { button, page, share, sound, words } = lookOf(before, whose)

          return replaceLook(before, whose, { ...next, button, page, share, sound, words })
        }),
      replace: (next) => setLooks((before) => replaceLook(before, whose, next)),
      hasOwn: (one) => looks.own[idOf(one)] !== undefined,
      forgetOwn: () => setLooks((before) => forgetLook(before, id)),
      useForAll: () => setLooks((before) => ({ site: lookOf(before, id), own: {} })),
      designAll: () =>
        setLooks(({ site: { button, page, share, sound, words } }) => ({
          site: { preset: "auto", taste: learned.taste, button, page, share, sound, words },
          own: {}
        })),
      nfts,
      owned,
      holding,
      hold,
      nft,
      choose: (next) => {
        setChosen(next)
        setAdded((before) =>
          [...before, ...popular].some((known) => idOf(known) === idOf(next)) ? before : [next, ...before]
        )
      },
      learned,
      learn: (better, other) => {
        const taste = Design.learn(learned.taste, better, other)
        setLearned({ taste, choices: learned.choices + 1 })
        setLooks((before) => before.site.preset === "auto" ? { ...before, site: { ...before.site, taste } } : before)
      },
      forgetTaste,
      answers,
      answer: (over) => setAnswers((before) => ({ ...before, ...over })),
      actions
    }
  }, [
    actions,
    answers,
    appearance,
    designed,
    forgetTaste,
    holding,
    id,
    learned,
    look,
    looks,
    nft,
    nfts,
    owned,
    scope,
    setLearned,
    whose
  ])

  return <Context value={value}>{children}</Context>
}

export const usePlayground = (): Playground => {
  const playground = useContext(Context)
  if (playground === null) throw new Error("There is no PlaygroundProvider above this component.")

  return playground
}
