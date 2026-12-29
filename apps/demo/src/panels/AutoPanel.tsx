import type { Design } from "@awakened-fun/widget"
import { Sparkles } from "lucide-react"
import { useState } from "react"

import { Hint } from "../controls/Field.tsx"
import { Group } from "../controls/Group.tsx"
import { PackGrid } from "../controls/PackGrid.tsx"
import { titleOf } from "../nfts/words.ts"
import type { Look } from "../playground/looks.ts"
import { usePlayground } from "../playground/Playground.tsx"
import { Button } from "../ui/Button.tsx"
import { labelOf } from "./choices.ts"
import { useSuggestions } from "./useSuggestions.ts"

const count = 12

/** Its pattern, which is what somebody sees first. Ice has none. */
const nameOf = ({ appearance, marks }: Design.Design): string => {
  if (appearance.style === "ice") return labelOf(appearance.ice?.type ?? "clear")
  const part = (kind: string) => Object.keys(marks).find((mark) => mark.startsWith(`${kind}:`))?.slice(kind.length + 1)

  return labelOf(part("motif") ?? "design")
}

const Pair = ({ designs }: { readonly designs: ReadonlyArray<Design.Design> }) => {
  const { forgetTaste, learn, learned: { choices }, nft } = usePlayground()
  const [round, setRound] = useState(0)
  // Two that are not next to each other in the list, so there is something to decide.
  const left = designs[(round * 5) % designs.length]
  const right = designs[(round * 5 + 4) % designs.length]
  if (left === undefined || right === undefined || left === right) return null

  const pick = (better: Design.Design, other: Design.Design) => {
    learn(better, other)
    setRound(round + 1)
  }

  return (
    <Group title="Which one is better?">
      <div className="grid grid-cols-2 gap-2">
        {([[left, right], [right, left]] as const).map(([each, other], i) => (
          <button
            key={i}
            type="button"
            aria-label={`${nameOf(each)} is better`}
            className="rounded-xl bg-field p-4 transition-[background-color,scale] duration-150 hover:bg-field-hover active:scale-98"
            onClick={() => pick(each, other)}
          >
            <awakened-pack nft={nft} appearance={each.appearance} />
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <Hint>
          {choices === 0
            ? "Each choice teaches it what you like."
            : `It has learned from ${choices} ${choices === 1 ? "choice" : "choices"}.`}
        </Hint>
        <span className="flex gap-1">
          {choices === 0 ? null : <Button look="ghost" size="small" onClick={forgetTaste}>Forget</Button>}
          <Button look="ghost" size="small" onClick={() => setRound(round + 1)}>Skip</Button>
        </span>
      </div>
    </Group>
  )
}

/** Looks that were designed for this NFT, and a way to teach the designer. */
export const AutoPanel = () => {
  const { designAll, learned: { taste }, look, nft, setScope, startFrom } = usePlayground()
  const { style = "card" } = look
  const designs = useSuggestions(nft, style, taste, count)
  const choices = designs.map((design, i) => {
    const appearance: Look = design.appearance

    return {
      key: String(i),
      label: nameOf(design),
      appearance,
      isUsed: look.pattern === appearance.pattern && look.colors === appearance.colors &&
        look.light === appearance.light
    }
  })

  return (
    <>
      <Group title={`Made for ${titleOf(nft)}`}>
        <Hint>Found from the picture: its colours, its style and how much is going on in it.</Hint>
        {designs.length === 0
          ? (
            <output aria-label="Designing" className="-mx-1 grid grid-cols-3 gap-1">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} className="p-2">
                  <span className="block aspect-2/3 animate-pulse rounded-lg bg-field" />
                </span>
              ))}
            </output>
          )
          : (
            <PackGrid
              choices={choices}
              nft={nft}
              value={choices.find(({ isUsed }) => isUsed)?.key ?? null}
              onChoose={({ appearance }) => startFrom(appearance)}
            />
          )}
      </Group>
      {designs.length === 0 ? null : <Pair designs={designs} />}
      <Group title="Every NFT">
        <Button
          look="primary"
          className="w-full"
          onClick={() => {
            designAll()
            setScope("all")
          }}
        >
          <Sparkles />
          Design one for each NFT
        </Button>
        <Hint>
          Sets preset to auto with what it has learned, so every visitor's NFT gets the best look for its own picture.
          It replaces the looks you made here.
        </Hint>
      </Group>
    </>
  )
}
