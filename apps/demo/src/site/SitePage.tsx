import { usePlayground } from "../playground/Playground.tsx"

/** A website for the widget to sit on: what somebody sees of an NFT before it wakes. */
export const SitePage = () => {
  const { nft, nfts } = usePlayground()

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
          <img src={nft.image.url ?? undefined} alt="" className="aspect-square w-full rounded-2xl object-cover" />
          <div>
            <h1 className="text-4xl font-semibold tracking-tight">{nft.name ?? `#${nft.tokenId}`}</h1>
            <p className="mt-3 max-w-sm text-zinc-600">
              One of twelve who have been standing very still since they were drawn. This one looks ready to talk.
            </p>
          </div>
        </div>
        <h2 className="mt-12 text-lg font-semibold">The others</h2>
        <div className="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-6">
          {nfts.slice(0, 12).map((other) => (
            <img
              key={`${other.name}${other.tokenId}`}
              src={other.image.url ?? undefined}
              alt=""
              className="aspect-square w-full rounded-xl object-cover"
            />
          ))}
        </div>
      </div>
    </div>
  )
}
