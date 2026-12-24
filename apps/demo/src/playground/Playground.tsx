import type { Actions, Appearance, OwnedNft, Preset } from "@awakened-fun/widget"
import { createContext, type ReactNode, useContext, useMemo, useState } from "react"

import { idOf } from "../nfts/idOf.ts"
import { samplesOf } from "../nfts/samples.ts"
import { type Answers, pretendActions } from "./pretendActions.ts"

interface Playground {
  readonly appearance: Appearance.Appearance
  readonly change: (over: Partial<Appearance.Appearance>) => void
  /** Starts again from a preset. The button, the page, the sound and the words stay as they are. */
  readonly startFrom: (preset: Preset.Name) => void
  readonly replace: (appearance: Appearance.Appearance) => void
  readonly nfts: ReadonlyArray<OwnedNft.OwnedNft>
  readonly nft: OwnedNft.OwnedNft
  readonly choose: (nft: OwnedNft.OwnedNft) => void
  readonly shuffle: () => void
  readonly answers: Answers
  readonly answer: (over: Partial<Answers>) => void
  readonly actions: Actions.Actions
}

const Context = createContext<Playground | null>(null)

export const PlaygroundProvider = ({ children }: { readonly children: ReactNode }) => {
  const [appearance, setAppearance] = useState<Appearance.Appearance>({})
  const [round, setRound] = useState(0)
  const [added, setAdded] = useState<ReadonlyArray<OwnedNft.OwnedNft>>([])
  const samples = useMemo(() => samplesOf(round), [round])
  const [chosen, setChosen] = useState<OwnedNft.OwnedNft | null>(null)
  const [answers, setAnswers] = useState<Answers>({ connect: "yes", awaken: "yes", name: "yes", hasNames: true })
  const actions = useMemo(() => pretendActions(answers), [answers])

  const value = useMemo((): Playground => {
    const nfts = [...added, ...samples]
    const nft = chosen ?? nfts[0]
    if (nft === undefined) throw new Error("There are always samples.")

    return {
      appearance,
      change: (over) => setAppearance((before) => ({ ...before, ...over })),
      startFrom: (preset) =>
        setAppearance(({ button, page, sound, words }) => ({ preset, button, page, sound, words })),
      replace: setAppearance,
      nfts,
      nft,
      choose: (next) => {
        setChosen(next)
        setAdded((before) =>
          [...before, ...samples].some((known) => idOf(known) === idOf(next)) ? before : [next, ...before]
        )
      },
      shuffle: () => {
        setRound(round + 1)
        setChosen(samplesOf(round + 1)[0] ?? null)
      },
      answers,
      answer: (over) => setAnswers((before) => ({ ...before, ...over })),
      actions
    }
  }, [actions, added, answers, appearance, chosen, round, samples])

  return <Context value={value}>{children}</Context>
}

export const usePlayground = (): Playground => {
  const playground = useContext(Context)
  if (playground === null) throw new Error("There is no PlaygroundProvider above this component.")

  return playground
}
