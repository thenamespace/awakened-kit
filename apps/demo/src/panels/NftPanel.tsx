import type { OwnedNft } from "@awakened-fun/widget"
import { useState } from "react"
import { type Address, isAddress } from "viem"
import { useAccount, useDisconnect } from "wagmi"

import { File } from "../controls/File.tsx"
import { Text } from "../controls/Text.tsx"
import { idOf } from "../nfts/idOf.ts"
import { nftOf } from "../nfts/samples.ts"
import { alchemyKey, useOwnedNfts } from "../nfts/useOwnedNfts.ts"
import { usePlayground } from "../playground/Playground.tsx"
import { useConnectWallet } from "../wallet/useConnectWallet.ts"

const pictureOf = ({ image: { thumbnailUrl, url } }: OwnedNft.OwnedNft) => thumbnailUrl ?? url ?? undefined

const Tiles = ({ nfts }: { readonly nfts: ReadonlyArray<OwnedNft.OwnedNft> }) => {
  const { choose, nft: chosen } = usePlayground()

  return (
    <div className="grid grid-cols-4 gap-2">
      {nfts.map((nft) => (
        <button
          key={idOf(nft)}
          type="button"
          title={nft.name ?? `#${nft.tokenId}`}
          aria-label={nft.name ?? `#${nft.tokenId}`}
          aria-pressed={idOf(nft) === idOf(chosen)}
          className="overflow-hidden rounded-xl bg-field aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-white"
          onClick={() => choose(nft)}
        >
          <img src={pictureOf(nft)} alt="" loading="lazy" className="aspect-square w-full object-cover" />
        </button>
      ))}
    </div>
  )
}

const RealNfts = ({ apiKey, owner }: { readonly owner: Address; readonly apiKey: string }) => {
  const { data, error, isPending } = useOwnedNfts(owner, apiKey)
  if (isPending) return <output className="text-xs text-quiet">Looking for NFTs</output>
  if (error !== null) return <p role="alert" className="text-xs text-red-300">{error.message}</p>
  if (data.items.length === 0) {
    return (
      <p className="text-xs leading-snug text-quiet">
        {apiKey === ""
          ? "None found. Without an Alchemy key only Bored Apes, Pudgy Penguins, Azuki and Doodles can be found."
          : "This account holds no NFTs on Ethereum or Base."}
      </p>
    )
  }

  return <Tiles nfts={data.items} />
}

export const NftPanel = () => {
  const { choose, nfts, shuffle } = usePlayground()
  const { address } = useAccount()
  const { mutate: disconnect } = useDisconnect()
  const connect = useConnectWallet()
  const [typed, setTyped] = useState("")
  const [apiKey, setApiKey] = useState(alchemyKey)
  const [problem, setProblem] = useState<string | null>(null)
  const owner = isAddress(typed) ? typed : address ?? null

  return (
    <>
      <Tiles nfts={nfts} />
      <button
        type="button"
        className="h-9 justify-self-start rounded-lg bg-field px-3 text-[13px] text-zinc-300 hover:text-white"
        onClick={shuffle}
      >
        Other characters
      </button>
      <File
        label="Any picture"
        hint="A linked picture shows only if its server allows other sites to read it."
        value={null}
        onChange={(url) => {
          if (url !== null) choose(nftOf({ url, id: Date.now() % 10_000, name: "My NFT", collection: "My collection" }))
        }}
      />
      <div className="grid gap-3 border-t border-line pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-medium text-zinc-200">Real NFTs</h3>
          <button
            type="button"
            className="h-9 rounded-lg bg-white px-3 text-[13px] font-medium text-black"
            onClick={() => {
              setProblem(null)
              if (address !== undefined) disconnect({})
              else connect().catch((error: Error) => setProblem(error.message))
            }}
          >
            {address === undefined ? "Connect wallet" : `Disconnect ${address.slice(0, 6)}`}
          </button>
        </div>
        {problem === null ? null : <p role="alert" className="text-xs text-red-300">{problem}</p>}
        <Text label="Or look at any address" value={typed} placeholder="0x…" onChange={setTyped} />
        {alchemyKey === ""
          ? (
            <Text
              label="Alchemy key"
              hint="Optional. Finds every NFT instead of four collections. It stays in this tab."
              value={apiKey}
              onChange={setApiKey}
            />
          )
          : null}
        {owner === null ? null : <RealNfts key={owner} owner={owner} apiKey={apiKey} />}
      </div>
    </>
  )
}
