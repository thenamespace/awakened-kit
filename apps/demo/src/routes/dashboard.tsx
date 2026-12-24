import { Plan } from "@awakened-fun/sdk"
import * as Wagmi from "@awakened-fun/sdk/Wagmi"
import { type AwakenButton, type Config, Feature, type OwnedNft } from "@awakened-fun/widget"
import { createFileRoute } from "@tanstack/react-router"
import { SlidersHorizontal } from "lucide-react"
import { useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useAccount, useConfig, useDisconnect } from "wagmi"
import { mainnet } from "wagmi/chains"

import { Toggle } from "../controls/Toggle.tsx"
import { Collection } from "../dashboard/Collection.tsx"
import { mainnets } from "../dashboard/mainnets.ts"
import { type Finder, finders, firstFinder } from "../dashboard/useHoldings.ts"
import { idOf } from "../nfts/idOf.ts"
import { hasAlchemy, hasOpenSea } from "../nfts/providers.ts"
import { usePlayground } from "../playground/Playground.tsx"
import { Button } from "../ui/Button.tsx"
import { Popover } from "../ui/Popover.tsx"
import { Segmented } from "../ui/Segmented.tsx"
import { useConnectWallet } from "../wallet/useConnectWallet.ts"

const everywhere = "all"
/** The list on the page is the choice, so the widget has none of its own. */
const none: ReadonlyArray<OwnedNft.OwnedNft> = []
const chainChoices = [everywhere, ...mainnets.map(({ id }) => `${id}`)]

/** The real thing: the visitor's own NFTs, on the chains they are on, woken with their own wallet and real gas. */
const Dashboard = () => {
  const { appearance } = usePlayground()
  const wagmi = useConfig()
  const { address } = useAccount()
  const { mutate: disconnect } = useDisconnect()
  const connect = useConnectWallet()
  const button = useRef<AwakenButton.AwakenButton>(null)
  const [refused, setRefused] = useState(false)
  const [chain, setChain] = useState(everywhere)
  const [finder, setFinder] = useState<Finder | null>(firstFinder)
  const [features, setFeatures] = useState({ wallet: false, payments: false })
  const [chosen, setChosen] = useState<OwnedNft.OwnedNft | null>(null)
  const [woken, setWoken] = useState<ReadonlySet<string>>(new Set())

  const client = useMemo(() => Wagmi.fromConfig(wagmi, { chainId: mainnet.id, storage: Plan.localStorage() }), [wagmi])
  const config = useMemo((): Config.Config => ({
    client,
    features: [
      ...(features.wallet ? [Feature.nftWallet()] : []),
      ...(features.payments ? [Feature.payments()] : [])
    ]
  }), [client, features])
  const actions = useMemo(() => ({ connect }), [connect])

  const open = (nft: OwnedNft.OwnedNft) => {
    // The widget has to know which one before it opens, and it may only make a sound while this press lasts.
    flushSync(() => setChosen(nft))
    void button.current?.updateComplete.then(() => button.current?.open())
  }

  return (
    <main className="h-full overflow-y-auto">
      <div className="mx-auto grid max-w-5xl gap-5 px-4 pt-8 pb-28">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="grid min-w-60 flex-1 gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Your NFTs</h1>
            <p className="text-[13px] leading-relaxed text-pretty text-quiet">
              Pick one to wake it up. This is real: it costs gas, and it cannot be undone.
            </p>
          </div>
          {address === undefined ? null : (
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-quiet" title={address}>
                {address.slice(0, 6)}…{address.slice(-4)}
              </span>
              <Button onClick={() => disconnect({})}>Disconnect</Button>
            </div>
          )}
        </header>
        {address === undefined
          ? (
            <section className="grid justify-items-center gap-4 rounded-2xl bg-panel px-6 py-16 text-center shadow-raised">
              <p className="max-w-sm text-[13px] leading-relaxed text-pretty text-quiet">
                Connect your wallet to see your NFTs on Ethereum, Base and Robinhood Chain.
              </p>
              <Button
                look="primary"
                onClick={() => void connect().then(() => setRefused(false), () => setRefused(true))}
              >
                Connect wallet
              </Button>
              {refused ? <p role="alert" className="text-xs text-red-300">The wallet did not connect.</p> : null}
            </section>
          )
          : (
            <>
              <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
                {finder === null ? null : (
                  <Segmented
                    label="Chain"
                    isCompact
                    of={chainChoices}
                    value={chain}
                    labelOf={(value) => mainnets.find(({ id }) => `${id}` === value)?.short ?? "All"}
                    onChange={setChain}
                  />
                )}
                <Popover
                  label="What waking sets up"
                  trigger={
                    <Button className="ml-auto max-sm:size-9 max-sm:px-0" aria-label="What waking sets up">
                      <SlidersHorizontal />
                      <span className="max-sm:hidden">Options</span>
                    </Button>
                  }
                >
                  <div className="grid gap-3">
                    <Toggle
                      label="A wallet of its own"
                      hint="It moves with the NFT. More gas."
                      value={features.wallet}
                      onChange={(wallet) => setFeatures((before) => ({ ...before, wallet }))}
                    />
                    <Toggle
                      label="Payments"
                      hint="Says where it gets paid. One more signature."
                      value={features.payments}
                      onChange={(payments) => setFeatures((before) => ({ ...before, payments }))}
                    />
                    {finder === null || !hasAlchemy || !hasOpenSea ? null : (
                      <Segmented
                        label="Who finds your NFTs"
                        of={finders}
                        value={finder}
                        labelOf={(value) => value === "opensea" ? "OpenSea" : "Alchemy"}
                        onChange={setFinder}
                      />
                    )}
                  </div>
                </Popover>
              </div>
              <Collection
                client={client}
                owner={address}
                finder={finder}
                chainId={chain === everywhere ? null : Number(chain)}
                woken={woken}
                onOpen={open}
              />
            </>
          )}
      </div>
      {address === undefined ? null : (
        <awakened-button
          ref={button}
          config={config}
          account={address}
          nft={chosen}
          nfts={none}
          // The list above is the way in. After that it goes back into its button, like on any site.
          className={chosen === null ? "invisible" : ""}
          actions={actions}
          appearance={appearance}
          onawake={({ detail: { nft } }) => setWoken((before) => new Set(before).add(idOf(nft)))}
        />
      )}
    </main>
  )
}

export const Route = createFileRoute("/dashboard")({ component: Dashboard })
