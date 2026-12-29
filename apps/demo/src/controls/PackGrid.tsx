import type { Appearance, OwnedNft } from "@awakened-fun/widget"

import { forStyle, type Look } from "../playground/looks.ts"
import { usePlayground } from "../playground/Playground.tsx"

export interface PackChoice {
  readonly key: string
  readonly label: string
  readonly appearance: Look
}

/** A picture is drawn again for each new object, so a look in a style is made once. */
const worn = new WeakMap<Look, Map<Appearance.Style, Appearance.Appearance>>()

const wear = (look: Look, style: Appearance.Style): Appearance.Appearance => {
  const known = worn.get(look) ?? new Map<Appearance.Style, Appearance.Appearance>()
  const appearance = known.get(style) ?? forStyle({ style, ...look })
  worn.set(look, known.set(style, appearance))

  return appearance
}

/** Looks to choose from, each on what the NFT is in. */
export const PackGrid = (
  { choices, nft, onChoose, value }: {
    readonly choices: ReadonlyArray<PackChoice>
    readonly nft: OwnedNft.OwnedNft
    readonly value: string | null
    readonly onChoose: (choice: PackChoice) => void
  }
) => {
  const { look: { style = "card" } } = usePlayground()

  return (
    <div className="-mx-1 grid grid-cols-3 gap-1">
      {choices.map((choice) => (
        <button
          key={choice.key}
          type="button"
          aria-pressed={choice.key === value}
          className="group grid content-start gap-1.5 rounded-xl p-2 text-center text-xs text-quiet transition-colors duration-150 hover:bg-field hover:text-white aria-pressed:bg-field aria-pressed:text-white aria-pressed:shadow-[inset_0_0_0_1.5px_#fff]"
          onClick={() => onChoose(choice)}
        >
          <awakened-pack
            nft={nft}
            appearance={wear(choice.appearance, style)}
            className="transition-transform duration-200 ease-out group-hover:-translate-y-0.5 motion-reduce:transition-none"
          />
          <span className="truncate">{choice.label}</span>
        </button>
      ))}
    </div>
  )
}
