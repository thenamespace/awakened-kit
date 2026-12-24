import type { Actions } from "@awakened-fun/widget"
import { createFileRoute } from "@tanstack/react-router"
import { useMemo, useState } from "react"
import { useAccount, useDisconnect } from "wagmi"

import { alchemyKey, useOwnedNfts } from "../nfts/useOwnedNfts.ts"
import { holdings, usePlayground } from "../playground/Playground.tsx"
import { SitePage } from "../site/SitePage.tsx"
import { Button } from "../ui/Button.tsx"
import { Segmented } from "../ui/Segmented.tsx"
import { useConnectWallet } from "../wallet/useConnectWallet.ts"

const wallets = ["pretend", "mine", "one"] as const
const walletNames = { pretend: "Pretend wallet", mine: "My wallet", one: "No wallet" } as const

/** The widget as a visitor of a website meets it. */
const Site = () => {
  const { actions, appearance, hold, holding, nft, owned } = usePlayground()
  const [wallet, setWallet] = useState<typeof wallets[number]>("pretend")
  const [isConnected, setIsConnected] = useState(false)
  const { address } = useAccount()
  const { mutate: disconnect } = useDisconnect()
  const connect = useConnectWallet()
  const { data, isError } = useOwnedNfts(wallet === "mine" ? address ?? null : null, alchemyKey)

  const own = useMemo((): Actions.Actions => ({
    ...actions,
    connect: wallet === "mine" ? connect : async () => {
      await actions.connect?.()
      setIsConnected(true)
    }
  }), [actions, connect, wallet])

  const account = wallet === "one" ? undefined : wallet === "mine" ? address ?? null : isConnected ? "0x1" : null

  return (
    <main className="flex h-full flex-col">
      <div className="flex h-13 shrink-0 items-center gap-3 overflow-x-auto border-b border-line px-3 [scrollbar-width:none]">
        <Segmented
          label="Wallet"
          isCompact
          of={wallets}
          value={wallet}
          labelOf={(value) => walletNames[value]}
          onChange={setWallet}
        />
        {wallet === "pretend"
          ? (
            <Segmented
              label="How many NFTs the visitor has"
              isCompact
              of={holdings}
              value={holding}
              labelOf={(value) => value === "1" ? "One NFT" : value === "all" ? "All" : value}
              onChange={hold}
            />
          )
          : null}
        {account === undefined || account === null ? null : (
          <Button
            look="ghost"
            className="ml-auto"
            onClick={() => {
              setIsConnected(false)
              if (wallet === "mine") disconnect({})
            }}
          >
            Disconnect
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SitePage />
      </div>
      <awakened-button
        // Woken NFTs are remembered by the element, and another wallet has others.
        key={wallet}
        account={account}
        nft={wallet === "one" ? nft : null}
        // Nothing found and nothing to be found look the same to a visitor.
        nfts={wallet === "mine" ? isError ? [] : data?.items : owned}
        appearance={appearance}
        actions={own}
      />
    </main>
  )
}

export const Route = createFileRoute("/site")({ component: Site })
