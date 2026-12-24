import type { OwnedNft } from "@awakened-fun/widget"
import { Plus } from "lucide-react"
import { useState } from "react"
import { type Address, isAddress } from "viem"
import { useAccount, useDisconnect } from "wagmi"

import { File } from "../controls/File.tsx"
import { Group } from "../controls/Group.tsx"
import { Text } from "../controls/Text.tsx"
import { usePlayground } from "../playground/Playground.tsx"
import { useServer } from "../server/useServer.ts"
import { Button } from "../ui/Button.tsx"
import { Dialog } from "../ui/Dialog.tsx"
import { useConnectWallet } from "../wallet/useConnectWallet.ts"
import { idOf } from "./idOf.ts"
import { nftOfPicture } from "./ownPicture.ts"
import { useOwnedNfts } from "./useOwnedNfts.ts"
import { pictureOf, titleOf } from "./words.ts"

const Found = (
  { apiKey, onChoose, owner }: {
    readonly owner: Address
    readonly apiKey: string
    readonly onChoose: (nft: OwnedNft.OwnedNft) => void
  }
) => {
  const { hasAlchemy } = useServer()
  const { data, error, isPending } = useOwnedNfts(owner, apiKey)
  if (isPending) return <output className="text-xs text-quiet">Looking for NFTs</output>
  if (error !== null) return <p role="alert" className="text-xs text-red-300">{error.message}</p>
  if (data.items.length === 0) {
    return (
      <p className="text-xs leading-snug text-quiet">
        {!hasAlchemy && apiKey === ""
          ? "None found. Without an Alchemy key only Bored Apes, Pudgy Penguins, Azuki and Doodles can be found."
          : "This account holds no NFTs on Ethereum or Base."}
      </p>
    )
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2">
      {data.items.map((nft) => (
        <button
          key={idOf(nft)}
          type="button"
          title={titleOf(nft)}
          aria-label={titleOf(nft)}
          className="transition-transform duration-150 hover:scale-103 active:scale-97"
          onClick={() => onChoose(nft)}
        >
          <img
            src={pictureOf(nft)}
            alt=""
            loading="lazy"
            className="aspect-square w-full rounded-xl bg-field object-cover outline-1 -outline-offset-1 outline-white/10"
          />
        </button>
      ))}
    </div>
  )
}

/** Brings an NFT that is not in the list: any picture, or one from a wallet. */
export const AddNft = () => {
  const { choose } = usePlayground()
  const { hasAlchemy } = useServer()
  const { address } = useAccount()
  const { mutate: disconnect } = useDisconnect()
  const connect = useConnectWallet()
  const [isOpen, setIsOpen] = useState(false)
  const [picture, setPicture] = useState<string | null>(null)
  const [typed, setTyped] = useState("")
  const [apiKey, setApiKey] = useState("")
  const [problem, setProblem] = useState<string | null>(null)
  const owner = isAddress(typed) ? typed : address ?? null

  const add = (nft: OwnedNft.OwnedNft) => {
    choose(nft)
    setIsOpen(false)
  }

  const toggleWallet = () => {
    setProblem(null)
    if (address !== undefined) disconnect({})
    else connect().catch((error: Error) => setProblem(error.message))
  }

  return (
    <Dialog
      title="Use another NFT"
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      trigger={
        <Button aria-label="Use another NFT">
          <Plus />
          <span className="max-sm:hidden">Yours</span>
        </Button>
      }
    >
      <Group title="Any picture">
        <File
          label="Picture"
          hint="A linked picture shows only if its server allows other sites to read it."
          value={picture}
          onChange={setPicture}
        />
        <Button
          look="primary"
          className="justify-self-start"
          disabled={picture === null}
          onClick={() => {
            if (picture !== null) add(nftOfPicture(picture))
            setPicture(null)
          }}
        >
          Use this picture
        </Button>
      </Group>
      <Group title="From a wallet">
        <Button
          look={address === undefined ? "primary" : "field"}
          className="justify-self-start"
          onClick={toggleWallet}
        >
          {address === undefined ? "Connect wallet" : `Disconnect ${address.slice(0, 6)}`}
        </Button>
        {problem === null ? null : <p role="alert" className="text-xs text-red-300">{problem}</p>}
        <Text label="Or any address" value={typed} placeholder="0x…" onChange={setTyped} />
        {hasAlchemy ? null : (
          <Text
            label="Alchemy key"
            hint="Optional. Finds every NFT instead of four collections. It stays in this tab."
            value={apiKey}
            onChange={setApiKey}
          />
        )}
        {owner === null ? null : <Found key={owner} owner={owner} apiKey={apiKey} onChoose={add} />}
      </Group>
    </Dialog>
  )
}
