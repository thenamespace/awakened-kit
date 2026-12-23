import type { AwakenedError } from "@awakened-fun/sdk"
import * as Risk from "@awakened-fun/sdk/effect/Risk"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { concatHex, encodeFunctionData, keccak256, numberToHex, parseAbi } from "viem"

import { awakenedKitty, nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { spender as provider, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...awakenedKitty } as const

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

const question = encodeFunctionData({
  abi: parseAbi(["function getLatestRiskScore(uint256 agentId) view returns (uint8)"]),
  functionName: "getLatestRiskScore",
  args: [57013n]
})

// A provider that knows one agent: it returns `score` for exactly that question, and reverts for any other.
const providerCode = (score: number) =>
  concatHex([
    "0x365f5f37365f207f",
    keccak256(question),
    "0x14602f575f5ffd5b60",
    numberToHex(score, { size: 1 }),
    "0x5f5260205ff3"
  ])

DevnetTest.layer(Local, { isolate: true })("Risk.getScore", (it) => {
  it.effect("returns the provider's score with ERC-8126's word for it", () =>
    Effect.gen(function*() {
      const { ethereum, layer } = yield* withWallet()
      const answer = (score: number) =>
        ethereum.use((client) => client.setCode({ address: provider, bytecode: providerCode(score) }))
      const getScore = Risk.getScore({ nft, provider })

      const scores = yield* Effect.forEach(
        [0, 20, 21, 40, 41, 60, 61, 80, 81, 100],
        (score) => Effect.andThen(answer(score), Effect.provide(getScore, layer))
      )
      yield* answer(101)
      const refused = yield* code(getScore).pipe(Effect.provide(layer))

      assert.deepStrictEqual(scores, [
        { value: 0, tier: "low" },
        { value: 20, tier: "low" },
        { value: 21, tier: "moderate" },
        { value: 40, tier: "moderate" },
        { value: 41, tier: "elevated" },
        { value: 60, tier: "elevated" },
        { value: 61, tier: "high" },
        { value: 80, tier: "high" },
        { value: 81, tier: "critical" },
        { value: 100, tier: "critical" }
      ])
      assert.strictEqual(refused, "INVALID_ARGUMENT")
    }))

  it.effect("returns null when the provider reverts or the NFT has no agent, and fails when there is no provider", () =>
    Effect.gen(function*() {
      const { ethereum, layer } = yield* withWallet()
      const withoutProvider = yield* code(Risk.getScore({ nft, provider })).pipe(Effect.provide(layer))
      yield* ethereum.use((client) => client.setCode({ address: provider, bytecode: "0x5f5ffd" }))

      const scores = yield* Effect.all([
        Risk.getScore({ nft, provider }),
        Risk.getScore({ nft: { chainId: 1, ...ape }, provider })
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual([withoutProvider, ...scores], ["CONTRACT_NOT_DEPLOYED", null, null])
    }))
})
