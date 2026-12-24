import type { Actions } from "@awakened-fun/widget"
import { createFileRoute } from "@tanstack/react-router"
import { useMemo, useState } from "react"
import { useAccount, useDisconnect } from "wagmi"

import { alchemyKey, useOwnedNfts } from "../nfts/useOwnedNfts.ts"
import { usePlayground } from "../playground/Playground.tsx"
import { SitePage } from "../site/SitePage.tsx"
import { useConnectWallet } from "../wallet/useConnectWallet.ts"

const wallets = ["pretend", "mine", "one"] as const
const walletNames = { pretend: "Pretend wallet", mine: "My wallet", one: "One NFT, no wallet" } as const

/** The widget as a visitor of a website meets it. */
const Site = () => {
  const { actions, appearance, nft, nfts } = usePlayground()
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
      <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-line px-4 py-2">
        {wallets.map((each) => (
          <button
            key={each}
            type="button"
            aria-pressed={each === wallet}
            className="rounded-lg px-3 py-1.5 text-[13px] text-quiet hover:text-white aria-pressed:bg-field aria-pressed:text-white"
            onClick={() => setWallet(each)}
          >
            {walletNames[each]}
          </button>
        ))}
        {account === undefined || account === null ? null : (
          <button
            type="button"
            className="ml-auto rounded-lg px-3 py-1.5 text-[13px] text-quiet hover:text-white"
            onClick={() => {
              setIsConnected(false)
              if (wallet === "mine") disconnect({})
            }}
          >
            Disconnect
          </button>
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
        nfts={wallet === "mine" ? isError ? [] : data?.items : nfts}
        appearance={appearance}
        actions={own}
      />
    </main>
  )
}

export const Route = createFileRoute("/site")({ component: Site })
