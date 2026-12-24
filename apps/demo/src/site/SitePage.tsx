import { idOf } from "../nfts/idOf.ts"
import { pictureOf, titleOf } from "../nfts/words.ts"
import { usePlayground } from "../playground/Playground.tsx"

/** A website for the widget to sit on: what somebody sees of an NFT before it wakes. */
export const SitePage = () => {
  const { nft, owned } = usePlayground()
  const others = owned.filter((other) => idOf(other) !== idOf(nft)).slice(0, 12)

  return (
    <div className="min-h-full bg-white text-zinc-900">
      <div className="mx-auto max-w-4xl px-6 pt-8 pb-32">
        <div className="flex items-center justify-between text-sm">
          <span className="text-base font-semibold">{nft.collection.name ?? "Collection"}</span>
          <span className="flex gap-5 text-zinc-500">
            <span>Gallery</span>
            <span>Traits</span>
            <span>Holders</span>
          </span>
        </div>
        <div className="mt-8 grid items-center gap-8 sm:grid-cols-2">
          <img
            src={nft.image.url ?? undefined}
            alt=""
            className="aspect-square w-full rounded-2xl bg-zinc-100 object-cover outline-1 -outline-offset-1 outline-black/10"
          />
          <div>
            <h1 className="text-4xl font-semibold tracking-tight text-balance">{titleOf(nft)}</h1>
            <p className="mt-3 max-w-sm text-pretty text-zinc-600">
              It has been standing very still since it was drawn. This one looks ready to talk.
            </p>
          </div>
        </div>
        {others.length === 0 ? null : (
          <>
            <h2 className="mt-12 text-lg font-semibold">Also yours</h2>
            <div className="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-6">
              {others.map((other) => (
                <img
                  key={idOf(other)}
                  src={pictureOf(other)}
                  alt=""
                  className="aspect-square w-full rounded-xl bg-zinc-100 object-cover outline-1 -outline-offset-1 outline-black/10"
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
