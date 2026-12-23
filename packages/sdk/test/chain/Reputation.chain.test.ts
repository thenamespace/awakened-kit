import { type AwakenedError, Deployments, type Reputation as PromiseReputation } from "@awakened-fun/sdk"
import { Awakened, NftWallet, Payments, Reputation, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { type Address, encodeFunctionData, numberToHex, zeroHash } from "viem"

import { awakenedKitty, nft as ape, reputationAbi } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, nodeBehind, other, sent, spender, withPeople } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...awakenedKitty } as const
const agentId = 57013n
const { reputationRegistry } = Deployments.ethereum.contracts

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

// Feedback of 100, as anybody can give it without the SDK's rules.
const giveDirectly = Write.fromCalls({
  calls: [{
    to: reputationRegistry,
    data: encodeFunctionData({
      abi: reputationAbi,
      functionName: "giveFeedback",
      args: [agentId, 100n, 0, "", "", "", "", zeroHash]
    })
  }]
})

DevnetTest.layer(Local, { isolate: true })("Reputation", (it) => {
  it.effect("gives feedback that reads back, until its author revokes it", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, otherLayer, wallet } = yield* withPeople
      const uptime = { nft, value: 9977, decimals: 2, tags: ["uptime", "day"], endpoint: "https://example.com/a2a" }

      yield* Write.send(Reputation.give({ nft, value: 1n })).pipe(Effect.provide(otherLayer))
      const { before, indexes, refused, sends } = yield* Effect.gen(function*() {
        const { value } = yield* Write.send([
          Reputation.give({ nft, value: 87n, tags: ["starred"] }),
          Reputation.give(uptime)
        ])
        const before = yield* Reputation.list({ nft })
        const refused = yield* code(Write.send(Reputation.revoke({ nft, author: other.address, index: 1n })))
        const sends = sent(wallet.requests).length

        return { before, refused, sends, indexes: value.map(({ index }) => index) }
      }).pipe(Effect.provide(layer))
      yield* Write.send(Reputation.respond({ ...before.feedback[1]!, url: "https://example.com/answer.json" })).pipe(
        Effect.provide(otherLayer)
      )
      yield* Write.send(Reputation.revoke(before.feedback[1]!)).pipe(Effect.provide(layer))
      const after = yield* Reputation.list({ nft, authors: [account.address] }).pipe(Effect.provide(layer))
      const responses = yield* ethereum.use((client) =>
        client.readContract({
          address: reputationRegistry,
          abi: reputationAbi,
          functionName: "getResponseCount",
          args: [agentId, account.address, 1n, [other.address]]
        })
      )

      const base = { nft, agentId, author: account.address, relation: null }
      const starred = { ...base, index: 1n, value: 87n, decimals: 0, tags: ["starred"] }
      const measured = { ...base, index: 2n, value: 9977n, decimals: 2, tags: ["uptime", "day"] }
      assert.deepStrictEqual(indexes, [1n, 2n])
      assert.deepStrictEqual(before, {
        feedback: [
          { ...base, author: other.address, index: 1n, value: 1n, decimals: 0, tags: [] },
          starred,
          measured
        ],
        isComplete: true
      })
      assert.strictEqual(refused, "INVALID_ARGUMENT")
      assert.strictEqual(sends, 2)
      assert.strictEqual(responses, 1n)
      assert.deepStrictEqual(after, { feedback: [measured], isComplete: true })
    }))

  it.effect("averages values with different decimals, for the tags and the authors asked for", () =>
    Effect.gen(function*() {
      const { account, layer, otherLayer } = yield* withPeople
      const summary = (options?: Partial<PromiseReputation.getSummary.Parameters>) =>
        Effect.map(Reputation.getSummary({ nft, ...options }), ({ average, count }) => [count, average])

      const none = yield* summary().pipe(Effect.provide(layer))
      yield* Write.send(Reputation.give({ nft, value: 45, decimals: 1, tags: ["a"] })).pipe(Effect.provide(otherLayer))
      const answers = yield* Effect.gen(function*() {
        yield* Write.send(Reputation.give({ nft, value: -2, tags: ["a", "b"] }))
        yield* Write.send(Reputation.give({ nft, value: 1000, tags: ["c"] }))

        return [
          yield* summary({ tags: ["a"] }),
          yield* summary({ tags: ["", "b"] }),
          yield* summary({ authors: [other.address, other.address] }),
          yield* summary({ authors: [] }),
          yield* summary({ authors: [account.address], tags: ["c"] })
        ]
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(none, [0, null])
      assert.deepStrictEqual(answers, [[2, 1.25], [1, -2], [1, 4.5], [0, null], [1, 1000]])
    }))

  it.effect("leaves out the feedback of whoever belongs to the agent, and says how much", () =>
    Effect.gen(function*() {
      const { account, layer, otherLayer, thirdLayer } = yield* withPeople
      yield* holdNft(account.address, awakenedKitty)
      const via = NftWallet.via({ nft })
      const summary = (options?: Partial<PromiseReputation.getSummary.Parameters>) =>
        Effect.map(
          Reputation.getSummary({ nft, ...options }),
          ({ average, count, isComplete, leftOut }) => ({ average, count, isComplete, ...leftOut })
        ).pipe(Effect.provide(layer))
      const none = { isComplete: true, holder: 0, past_holder: 0, wallet: 0, payment_address: 0 }

      const refused = yield* Effect.gen(function*() {
        yield* Write.send(Payments.set({ nft, to: other.address, signer: other }))
        yield* Write.send(giveDirectly)
        yield* Write.send(giveDirectly, { via })

        return [
          yield* code(Write.send(Reputation.give({ nft, value: 100 }))),
          yield* code(Write.send(Reputation.give({ nft, value: 100 }), { via }))
        ]
      }).pipe(Effect.provide(layer))
      yield* Write.send(giveDirectly).pipe(Effect.provide(otherLayer))
      yield* Write.send(Reputation.give({ nft, value: 20 })).pipe(Effect.provide(thirdLayer))
      const held = yield* summary()
      const everybody = yield* summary({ include: "all" })
      yield* holdNft(spender, awakenedKitty)
      yield* Write.send(Reputation.give({ nft, value: 60 })).pipe(Effect.provide(layer))
      const sold = yield* summary()

      assert.deepStrictEqual(refused, ["OWN_AGENT", "OWN_AGENT"])
      assert.deepStrictEqual(held, { count: 1, average: 20, ...none, holder: 1, wallet: 1, payment_address: 1 })
      assert.deepStrictEqual(everybody, { count: 4, average: 80, ...none })
      // The one from when the account held the NFT does not count, and the one after it was sold does.
      assert.deepStrictEqual(sold, { count: 2, average: 40, ...none, past_holder: 1, wallet: 1, payment_address: 1 })
    }))

  it.effect("reads more authors than one call takes, and says when there are too many", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withPeople
      const strangers = (count: number) =>
        Array.from({ length: count }, (_, index): Address => numberToHex(index + 1, { size: 20 }))
      const read = (authors: ReadonlyArray<Address>) =>
        Effect.map(Reputation.list({ nft, authors }), ({ feedback, isComplete }) => [feedback.length, isComplete])

      const answers = yield* Effect.gen(function*() {
        yield* Write.send(Reputation.give({ nft, value: 1 }))

        return [
          yield* read([...strangers(250), account.address]),
          yield* read([account.address, ...strangers(2000)])
        ]
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(answers, [[1, true], [1, false]])
    }))

  it.effect("knows who held the NFT as far back as the RPC has blocks, and says so", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, options, otherLayer } = yield* withPeople
      const give = Write.send(Reputation.give({ nft, value: 80 }))
      const { receipts } = yield* give.pipe(Effect.provide(otherLayer))
      yield* ethereum.use((client) => client.mine({ blocks: 3 }))
      yield* give.pipe(Effect.provide(layer))
      const oldest = receipts[0]!.blockNumber + 2n
      const pruned = Awakened.layer({
        ...options,
        transports: nodeBehind(ethereum, ({ method, params }) => {
          if (method === "eth_call" && String(params[1]).startsWith("0x") && BigInt(params[1]) < oldest) {
            throw new Error("missing trie node")
          }
        })
      })
      const summary = (authors: ReadonlyArray<Address>) =>
        Effect.map(Reputation.getSummary({ nft, authors }), ({ count, isComplete }) => [count, isComplete])

      const [recent, both] = yield* Effect.all([
        summary([account.address]),
        summary([account.address, other.address])
      ]).pipe(Effect.provide(pruned))

      assert.deepStrictEqual([recent, both], [[1, true], [2, false]])
    }))

  it.effect("needs an agent to give feedback, and none to read it", () =>
    Effect.gen(function*() {
      const { layer } = yield* withPeople
      const asleep = { chainId: 1, ...ape }

      const [refused, listed] = yield* Effect.all([
        code(Write.send(Reputation.give({ nft: asleep, value: 1 }))),
        Reputation.list({ nft: asleep })
      ]).pipe(Effect.provide(layer))

      assert.strictEqual(refused, "NOT_REGISTERED")
      assert.deepStrictEqual(listed, { feedback: [], isComplete: true })
    }))

  it.effect("refuses what the registry cannot store, before the wallet opens", () =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withPeople
      const selection = { nft, author: other.address, index: 1n }
      const codes = yield* Effect.forEach([
        Reputation.give({ nft, value: 4.5 }),
        Reputation.give({ nft, value: 10n ** 38n + 1n }),
        Reputation.give({ nft, value: -(10n ** 38n) - 1n }),
        Reputation.give({ nft, value: 1, decimals: 19 }),
        Reputation.give({ nft, value: 1, tags: ["a", "b", "c"] }),
        Reputation.give({ nft, value: 1, fileHash: "0x01" }),
        Reputation.revoke({ nft, index: 0n }),
        Reputation.revoke({ nft, index: 2n ** 64n }),
        Reputation.respond({ ...selection, url: "" }),
        // The last letter has the wrong case, so somebody mistyped it.
        Reputation.respond({ ...selection, author: "0x56609a8e0601B9aFAbC90923bF20DF0523993ca6", url: "a" })
      ], (write) => code(Write.send(write))).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, Array.from({ length: 10 }, () => "INVALID_ARGUMENT"))
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))
})
