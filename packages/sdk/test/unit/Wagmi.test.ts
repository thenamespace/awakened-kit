import { Deployments } from "@awakened-fun/sdk"
import * as Wagmi from "@awakened-fun/sdk/effect/Wagmi"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { type Chain, http } from "viem"
import { base, foundry, mainnet, optimism, robinhood } from "viem/chains"
import { createConfig } from "wagmi"

// Choosing the chain makes no request: the transports are never called.
const wagmiConfig = (chains: readonly [Chain, ...Array<Chain>]) =>
  createConfig({
    chains,
    transports: Object.fromEntries(chains.map((chain) => [chain.id, http("http://127.0.0.1:1")])),
    storage: null
  })
const deployments = { [foundry.id]: { ...Deployments.ethereum, chainId: foundry.id } }

describe("Wagmi.fromConfig", () => {
  it.effect.each(
    [
      ["Ethereum when configured", [base, mainnet], {}, mainnet.id],
      ["the first chain with a built-in deployment", [optimism, robinhood, base], {}, robinhood.id],
      ["the first chain `deployments` covers", [foundry, base], { deployments }, foundry.id],
      ["the chain asked for", [mainnet, base], { chainId: base.id }, base.id]
    ] as const
  )("takes %s as the main chain", ([, chains, options, expected]) =>
    Effect.gen(function*() {
      const awakened = yield* Wagmi.fromConfig(wagmiConfig(chains), options)

      assert.strictEqual(awakened.chain.id, expected)
    }))

  it.effect.each(
    [
      ["no configured chain has a deployment", [optimism], {}],
      ["the chain asked for is not in the config", [mainnet], { chainId: base.id }]
    ] as const
  )("fails with UnknownChain when %s", ([, chains, options]) =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(Wagmi.fromConfig(wagmiConfig(chains), options))

      assert.strictEqual(error.reason._tag, "UnknownChain")
    }))
})
