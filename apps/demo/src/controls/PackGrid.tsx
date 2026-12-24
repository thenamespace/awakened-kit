import type { Appearance, OwnedNft } from "@awakened-fun/widget"

export interface PackChoice {
  readonly key: string
  readonly label: string
  readonly appearance: Appearance.Appearance
}

/** Packs to choose a look from. */
export const PackGrid = (
  { choices, nft, onChoose, value, wide = false }: {
    readonly choices: ReadonlyArray<PackChoice>
    readonly nft: OwnedNft.OwnedNft
    readonly value: string | null
    readonly wide?: boolean | undefined
    readonly onChoose: (choice: PackChoice) => void
  }
) => (
  <div className={`grid gap-2 ${wide ? "grid-cols-[repeat(auto-fill,minmax(132px,1fr))]" : "grid-cols-3"}`}>
    {choices.map((choice) => (
      <button
        key={choice.key}
        type="button"
        aria-pressed={choice.key === value}
        className="grid gap-1 rounded-xl p-1.5 text-center text-xs text-zinc-300 hover:bg-field hover:text-white aria-pressed:bg-field aria-pressed:text-white aria-pressed:outline-2 aria-pressed:outline-white"
        onClick={() => onChoose(choice)}
      >
        <awakened-pack nft={nft} appearance={choice.appearance} />
        {choice.label}
      </button>
    ))}
  </div>
)
