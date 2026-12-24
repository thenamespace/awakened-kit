import type { AwakenedError } from "@awakened-fun/sdk"
import { Awakened, Identity, NftWallet, Write } from "@awakened-fun/sdk/effect"
import { make as makePlan } from "@awakened-fun/sdk/internal/plan/plan"
import { make } from "@awakened-fun/sdk/internal/write/write"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { encodeFunctionData } from "viem"

import { agentAbi, moreTokenIds, newestAgentId, nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, other, sent, spender, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const [second] = moreTokenIds
const hat = { ...nft, tokenId: second } as const
const fileUrl = "https://example.com/hat.json"
const via = NftWallet.via({ nft })

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

// The NFT, held by the test's account, and another one in its wallet.
const withHat = Effect.fnUntraced(function*(...parameters: Parameters<typeof withWallet>) {
  const setup = yield* withWallet(...parameters)
  yield* holdNft(setup.account.address)
  const address = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(setup.layer))
  yield* holdNft(address, { address: ape.address, tokenId: second })

  return { ...setup, address }
})

DevnetTest.layer(Local, { isolate: true })("NftWallet.via", (it) => {
  it.effect("sends writes as the NFT's wallet, in one transaction without a wallet that batches", () =>
    Effect.gen(function*() {
      const { address, allowance, approve, layer, wallet } = yield* withHat()
      yield* Write.send(NftWallet.create({ nft })).pipe(Effect.provide(layer))
      const register = Identity.register({ nft: hat, fileUrl })

      const refused = yield* code(Write.send(register)).pipe(Effect.provide(layer))
      const { value: [{ agentId }] } = yield* Write.send([register, approve(5n)], { via }).pipe(Effect.provide(layer))

      assert.strictEqual(refused, "NOT_HOLDER")
      assert.strictEqual(agentId, newestAgentId + 1n)
      assert.strictEqual(yield* allowance(address), 5n)
      assert.strictEqual(sent(wallet.requests).length, 2)
    }))

  it.effect("sends what the same wallet sends, once", () =>
    Effect.gen(function*() {
      const { address, ethereum, layer } = yield* withHat()
      yield* ethereum.setBalance({ address, value: 7n })

      yield* Write.send(NftWallet.send({ nft, to: spender, value: 5n }), { via }).pipe(Effect.provide(layer))

      assert.strictEqual(yield* ethereum.use((client) => client.getBalance({ address })), 2n)
    }))

  it.effect("prepares a plan that creates the wallet first, and that anything can send later", () =>
    Effect.gen(function*() {
      const { address, allowance, approve, layer, wallet } = yield* withHat({ atomic: true })

      const plan = yield* Write.prepare(approve(5n), { via }).pipe(Effect.provide(layer))
      yield* Write.send(plan).pipe(Effect.provide(layer))
      // Too late to make it come from the NFT's wallet: it would come from the holder.
      const late = yield* Write.prepare(approve(6n)).pipe(
        Effect.flatMap((other) => code(Write.send(other, { via }))),
        Effect.provide(layer)
      )

      assert.strictEqual(late, "PLAN_INVALID")
      assert.strictEqual(plan.calls.length, 2)
      assert.strictEqual(yield* allowance(address), 5n)
      assert.deepStrictEqual(sent(wallet.requests), ["wallet_sendCalls"])
    }))

  it.effect("keeps a step that waits, and one the signer sends itself, apart and in order", () =>
    Effect.gen(function*() {
      const { account, address, layer } = yield* withHat()
      const call = (data: "0x01" | "0x02" | "0x03" | "0x04") => [{ to: spender, data, value: 0n }] as const
      const steps = make({
        operation: "Test.steps",
        options: undefined,
        plan: () =>
          Effect.succeed(makePlan({
            operation: "Test.steps",
            chainId: 1,
            account: account.address,
            steps: [
              { id: "a", description: "", calls: call("0x01") },
              { id: "b", description: "", calls: call("0x02"), from: "signer" },
              { id: "c", description: "", calls: call("0x03") },
              { id: "d", description: "", calls: call("0x04"), waitFor: { seconds: 60n } }
            ],
            requirements: [{ kind: "balance", amount: 1n }]
          })),
        value: () => undefined
      })

      const plan = yield* Write.prepare(steps, { via }).pipe(Effect.provide(layer))

      const registry = plan.calls[0]?.to
      assert.deepStrictEqual(
        plan.steps.map(({ calls, id, waitFor }) => ({ id, to: calls.map(({ to }) => to), waitFor })),
        [
          { id: "a", to: [registry, address], waitFor: undefined },
          { id: "b", to: [spender], waitFor: undefined },
          { id: "c", to: [address], waitFor: undefined },
          { id: "d", to: [address], waitFor: { seconds: 60n } }
        ]
      )
      assert.deepStrictEqual(plan.requirements, [{ kind: "balance", amount: 1n, account: address }])
    }))

  it.effect("has the rules of a send from the wallet: its user, its money, no NFT into itself, and its chain", () =>
    Effect.gen(function*() {
      const { account, address, approve, layer, options, overspend } = yield* withHat()
      const stranger = Awakened.layer({ ...options, account: other })
      const data = encodeFunctionData({
        abi: agentAbi,
        functionName: "transferFrom",
        args: [account.address, address, nft.tokenId]
      })
      const intoItself = Write.fromCalls({ calls: [{ to: ape.address, data }] })
      yield* Write.send(NftWallet.create({ nft })).pipe(Effect.provide(layer))

      const codes = [
        yield* code(Write.send(approve(5n), { via })).pipe(Effect.provide(stranger)),
        ...yield* Effect.all([
          code(Write.send(overspend, { via })),
          code(Write.send(intoItself, { via })),
          code(Write.send(approve(5n, 8453), { via }))
        ]).pipe(Effect.provide(layer))
      ]

      assert.deepStrictEqual(codes, [
        "NOT_HOLDER",
        "INSUFFICIENT_TOKEN_BALANCE",
        "OWNERSHIP_CYCLE",
        "PLAN_CHAIN_MISMATCH"
      ])
    }))
})
