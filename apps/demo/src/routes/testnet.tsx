import { Plan } from "@awakened-fun/sdk"
import * as Wagmi from "@awakened-fun/sdk/Wagmi"
import { type Config, Feature } from "@awakened-fun/widget"
import { createFileRoute } from "@tanstack/react-router"
import { type ReactNode, useMemo, useState } from "react"
import { useAccount, useConfig, useDisconnect, usePublicClient, useSwitchChain, useWriteContract } from "wagmi"

import { Toggle } from "../controls/Toggle.tsx"
import { usePlayground } from "../playground/Playground.tsx"
import { issuer } from "../testnet/issuer.ts"
import { makeSource, testNfts } from "../testnet/testNfts.ts"
import { Button } from "../ui/Button.tsx"
import { useConnectWallet } from "../wallet/useConnectWallet.ts"

const Section = ({ children, title }: { readonly title: string; readonly children: ReactNode }) => (
  <section className="grid gap-4 rounded-2xl bg-panel p-5 shadow-raised">
    <h2 className="text-sm font-semibold">{title}</h2>
    {children}
  </section>
)

/** Mints a test NFT for whoever is connected, and tells when it is there. */
const Mint = ({ onMinted }: { readonly onMinted: () => void }) => {
  const { address, chainId } = useAccount()
  const client = usePublicClient({ chainId: testNfts.chainId })
  const { mutateAsync: switchChain } = useSwitchChain()
  const { mutateAsync } = useWriteContract()
  const [state, setState] = useState<"idle" | "switching" | "minting" | "elsewhere" | "failed" | "done">("idle")

  const mint = async () => {
    if (address === undefined) return
    if (chainId !== testNfts.chainId) {
      setState("switching")
      try {
        await switchChain({ chainId: testNfts.chainId })
      } catch {
        setState("elsewhere")
        return
      }
    }
    setState("minting")
    try {
      const hash = await mutateAsync({ ...testNfts, functionName: "mint", args: [address] })
      await client?.waitForTransactionReceipt({ hash })
      setState("done")
      onMinted()
    } catch {
      setState("failed")
    }
  }

  const isBusy = state === "switching" || state === "minting"

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button look="primary" disabled={address === undefined || isBusy} onClick={() => void mint()}>
        {state === "switching" ? "Switching to Sepolia…" : state === "minting" ? "Minting…" : "Mint a test NFT"}
      </Button>
      <output className="text-xs text-quiet">
        {address === undefined
          ? "Connect a wallet first."
          : state === "elsewhere"
          ? "Switch your wallet to Sepolia to mint one."
          : state === "failed"
          ? "It was not minted. Do you have test ETH?"
          : state === "done"
          ? "It is yours. Open the button below."
          : "It costs a little test ETH."}
      </output>
    </div>
  )
}

/** The widget with the SDK, on a test network: what it does here, it does on any site. */
const Testnet = () => {
  const { appearance } = usePlayground()
  const wagmi = useConfig()
  const { address } = useAccount()
  const { mutate: disconnect } = useDisconnect()
  const connect = useConnectWallet()
  const [features, setFeatures] = useState({ wallet: true, payments: false, name: true })
  const [source, setSource] = useState(makeSource)
  const [refused, setRefused] = useState(false)

  // Another object makes the widget look for the NFTs again, so it is made only when something changed.
  const config = useMemo((): Config.Config => ({
    client: Wagmi.fromConfig(wagmi, { chainId: testNfts.chainId, storage: Plan.localStorage() }),
    source,
    collections: [testNfts],
    features: [
      ...(features.wallet ? [Feature.nftWallet()] : []),
      ...(features.payments ? [Feature.payments()] : []),
      ...(features.name ? [Feature.name({ issuer })] : [])
    ]
  }), [features, source, wagmi])
  const actions = useMemo(() => ({ connect }), [connect])

  return (
    <main className="h-full overflow-y-auto">
      <div className="mx-auto grid max-w-xl gap-4 px-4 pt-10 pb-36">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">Try it on a test network</h1>
        <p className="text-sm leading-relaxed text-pretty text-quiet">
          The same widget and the same transactions as on the Dashboard, on Sepolia. Nothing costs real money. An agent
          cannot be removed again, not even there.
        </p>
        <Section title="1. Your wallet">
          <div className="flex flex-wrap items-center gap-3">
            {address === undefined
              ? (
                <Button
                  look="primary"
                  onClick={() => void connect().then(() => setRefused(false), () => setRefused(true))}
                >
                  Connect wallet
                </Button>
              )
              : <Button onClick={() => disconnect({})}>Disconnect</Button>}
            <span className="min-w-0 truncate font-mono text-xs text-quiet">
              {address ?? (refused ? "The wallet did not connect." : "Nobody is connected.")}
            </span>
          </div>
        </Section>
        <Section title="2. Something to wake">
          <Mint onMinted={() => setSource(makeSource())} />
        </Section>
        <Section title="3. What waking sets up">
          <Toggle
            label="A wallet of its own"
            hint="ERC-6551. It moves with the NFT."
            value={features.wallet}
            onChange={(wallet) => setFeatures((before) => ({ ...before, wallet }))}
          />
          <Toggle
            label="Payments"
            hint="The agent says where it gets paid. One more signature."
            value={features.payments}
            onChange={(payments) => setFeatures((before) => ({ ...before, payments }))}
          />
          <Toggle
            label="A name"
            hint="From a pretend name server: the names stay in this browser."
            value={features.name}
            onChange={(name) => setFeatures((before) => ({ ...before, name }))}
          />
        </Section>
      </div>
      <awakened-button config={config} account={address ?? null} actions={actions} appearance={appearance} />
    </main>
  )
}

export const Route = createFileRoute("/testnet")({ component: Testnet })
