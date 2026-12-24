import type { Appearance, Preset } from "@awakened-fun/widget"
import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { type PackChoice, PackGrid } from "../controls/PackGrid.tsx"
import { eyes, materials, moods, origins, patterns, presets } from "../panels/choices.ts"
import { usePlayground } from "../playground/Playground.tsx"

const Wall = (
  { choices, note, onUse, title }: {
    readonly title: string
    readonly note?: string | undefined
    readonly choices: ReadonlyArray<PackChoice>
    readonly onUse: (choice: PackChoice) => void
  }
) => {
  const { nft } = usePlayground()

  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-semibold">
        {title} <span className="font-normal text-quiet tabular-nums">{choices.length}</span>
      </h2>
      {note === undefined ? null : <p className="max-w-prose text-[13px] text-quiet">{note}</p>}
      <PackGrid wide choices={choices} nft={nft} value={null} onChoose={onUse} />
    </section>
  )
}

const Gallery = () => {
  const { appearance, change, choose, nfts, replace, shuffle, startFrom } = usePlayground()
  const navigate = useNavigate()

  const use = (over: Partial<Appearance.Appearance>) => {
    change(over)
    void navigate({ to: "/" })
  }

  return (
    <main className="h-full overflow-y-auto">
      <div className="mx-auto grid max-w-6xl gap-12 px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Every look on one character</h1>
            <p className="mt-1 text-[13px] text-quiet">Choose a pack to open it in the studio.</p>
          </div>
          <div className="flex items-center gap-2">
            {nfts.slice(0, 6).map((each) => (
              <button
                key={`${each.name}${each.tokenId}`}
                type="button"
                aria-label={`Show ${each.name}`}
                className="overflow-hidden rounded-lg"
                onClick={() => choose(each)}
              >
                <img
                  src={each.image.thumbnailUrl ?? each.image.url ?? undefined}
                  alt=""
                  className="size-10 object-cover"
                />
              </button>
            ))}
            <button
              type="button"
              className="h-10 rounded-lg bg-field px-3 text-[13px] text-zinc-300 hover:text-white"
              onClick={shuffle}
            >
              Others
            </button>
          </div>
        </div>
        <Wall
          title="Presets"
          choices={presets}
          onUse={({ key }) => {
            startFrom(key as Preset.Name)
            void navigate({ to: "/" })
          }}
        />
        {patterns.map(({ choices, family }) => (
          <Wall
            key={family}
            title={`${family} patterns`}
            choices={choices}
            onUse={(choice) => use(choice.appearance)}
          />
        ))}
        <Wall title="Materials" choices={materials} onUse={(choice) => use(choice.appearance)} />
        <Wall title="Moods" choices={moods} onUse={({ appearance: { colors } }) => use({ colors })} />
        <Wall
          title="Where the colours come from"
          choices={origins}
          onUse={({ appearance: { colors } }) => use({ colors })}
        />
        <Wall
          title="Eyes"
          choices={eyes}
          onUse={({ appearance: { eyes: style } }) => use({ eyes: { ...appearance.eyes, ...style } })}
        />
        <button
          type="button"
          className="h-9 justify-self-start rounded-lg bg-field px-4 text-[13px] text-zinc-300 hover:text-white"
          onClick={() => replace({})}
        >
          Forget my look
        </button>
      </div>
    </main>
  )
}

export const Route = createFileRoute("/gallery")({ component: Gallery })
