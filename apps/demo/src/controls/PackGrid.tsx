import type { Appearance, OwnedNft } from "@awakened-fun/widget"

export interface PackChoice {
  readonly key: string
  readonly label: string
  readonly appearance: Appearance.Appearance
}

/** Packs to choose a look from. */
export const PackGrid = (
  { choices, nft, onChoose, value }: {
    readonly choices: ReadonlyArray<PackChoice>
    readonly nft: OwnedNft.OwnedNft
    readonly value: string | null
    readonly onChoose: (choice: PackChoice) => void
  }
) => (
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
          appearance={choice.appearance}
          className="transition-transform duration-200 ease-out group-hover:-translate-y-0.5 motion-reduce:transition-none"
        />
        <span className="truncate">{choice.label}</span>
      </button>
    ))}
  </div>
)
