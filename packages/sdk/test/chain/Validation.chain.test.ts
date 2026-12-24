import { type AwakenedError, Deployments, type Validation as PromiseValidation } from "@awakened-fun/sdk"
import { Validation, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { encodeFunctionData, type Hex, keccak256, pad } from "viem"

import { awakenedKitty, nft as ape, validationAbi, validationRegistry as registry } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, other, sent, withPeople } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...awakenedKitty } as const
const agentId = 57013n
const { adapter, identityRegistry } = Deployments.ethereum.contracts
const [first, second] = [keccak256("0x01"), keccak256("0x02")]

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

const requestData = (requestHash: Hex) =>
  encodeFunctionData({
    abi: validationAbi,
    functionName: "validationRequest",
    args: [other.address, agentId, "https://example.com/work.json", requestHash]
  })

// Ethereum's registry reads the testnets' identity registry, in its first slot. Here it reads the one of the agents.
const withRegistry = Effect.gen(function*() {
  const setup = yield* withPeople
  const { ethereum } = setup
  yield* ethereum.use((client) => client.setStorageAt({ address: registry, index: 0, value: pad(identityRegistry) }))

  return {
    ...setup,
    // As if the adapter had a function that asks.
    ask: Effect.fnUntraced(function*(requestHash: Hex) {
      yield* ethereum.setBalance({ address: adapter, value: 10n ** 18n })
      yield* ethereum.use((client) => client.impersonateAccount({ address: adapter }))
      yield* ethereum.send({ account: adapter, to: registry, data: requestData(requestHash) })
    })
  }
})

DevnetTest.layer(Local, { isolate: true })("Validation", (it) => {
  it.effect("reads what was asked and what the validator answered, and lets nobody else answer", () =>
    Effect.gen(function*() {
      const { ask, layer, otherLayer, wallet } = yield* withRegistry
      const summary = (options?: Partial<PromiseValidation.getSummary.Parameters>) =>
        Effect.map(Validation.getSummary({ nft, registry, ...options }), ({ average, count }) => [count, average])
      yield* ask(first)
      yield* ask(second)
      const answer = Validation.respond({ registry, requestHash: second, score: 80, tag: "re-executed", hash: first })

      const refused = yield* code(Write.send(answer)).pipe(Effect.provide(layer))
      const open = yield* summary().pipe(Effect.provide(layer))
      yield* Write.send(answer).pipe(Effect.provide(otherLayer))
      const [validations, one, answers] = yield* Effect.all([
        Validation.list({ nft, registry }),
        Validation.get({ registry, requestHash: second }),
        Effect.all([
          summary(),
          summary({ validators: [other.address], tag: "re-executed" }),
          summary({ validators: [adapter] }),
          summary({ validators: [] }),
          summary({ tag: "reviewed" })
        ])
      ]).pipe(Effect.provide(layer))

      const base = { agentId, validator: other.address }
      assert.deepStrictEqual([refused, sent(wallet.requests).length], ["INVALID_ARGUMENT", 0])
      assert.deepStrictEqual(validations.map((validation) => ({ ...validation, date: null })), [
        { ...base, requestHash: first, score: null, hash: null, tag: null, date: null },
        { ...base, requestHash: second, score: 80, hash: first, tag: "re-executed", date: null }
      ])
      assert.deepStrictEqual(one, validations[1])
      assert.deepStrictEqual(open, [0, null])
      assert.deepStrictEqual(answers, [[1, 80], [1, 80], [0, null], [0, null], [0, null]])
    }))

  it.effect("has no request, because the registry takes none from an NFT's holder", () =>
    Effect.gen(function*() {
      const { account, ask, layer } = yield* withRegistry
      yield* holdNft(account.address, awakenedKitty)

      const refused = yield* code(
        Write.send(Write.fromCalls({ calls: [{ to: registry, data: requestData(first) }] }))
      ).pipe(Effect.provide(layer))
      yield* ask(first)
      const { length } = yield* Validation.list({ nft, registry }).pipe(Effect.provide(layer))

      assert.deepStrictEqual([refused, length], ["CONTRACT_REVERTED", 1])
    }))

  it.effect("refuses a registry for other agents, and an address that is none", () =>
    Effect.gen(function*() {
      const { layer } = yield* withPeople

      const codes = yield* Effect.all([
        // As it is on Ethereum.
        code(Validation.list({ nft, registry })),
        code(Validation.get({ registry, requestHash: first })),
        code(Validation.getSummary({ nft, registry })),
        code(Write.send(Validation.respond({ registry, requestHash: first, score: 1 }))),
        code(Validation.list({ nft, registry: other.address }))
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, [
        "UNSUPPORTED_ON_DEPLOYMENT",
        "UNSUPPORTED_ON_DEPLOYMENT",
        "UNSUPPORTED_ON_DEPLOYMENT",
        "UNSUPPORTED_ON_DEPLOYMENT",
        "CONTRACT_NOT_DEPLOYED"
      ])
    }))

  it.effect("finds nothing for an NFT without an agent or a request nobody made, and answers neither", () =>
    Effect.gen(function*() {
      const { ask, layer, otherLayer } = yield* withRegistry
      const asleep = { chainId: 1, ...ape }
      yield* ask(second)
      const respond = (score: number, requestHash = second) =>
        code(Write.send(Validation.respond({ registry, requestHash, score })))

      const found = yield* Effect.all([
        Validation.list({ nft: asleep, registry }),
        Validation.getSummary({ nft: asleep, registry }),
        Validation.get({ registry, requestHash: first })
      ]).pipe(Effect.provide(layer))
      const refused = yield* Effect.all([respond(1, first), respond(101), respond(-1), respond(0.5)]).pipe(
        Effect.provide(otherLayer)
      )

      assert.deepStrictEqual(found, [[], { count: 0, average: null }, null])
      assert.deepStrictEqual(refused, ["INVALID_ARGUMENT", "INVALID_ARGUMENT", "INVALID_ARGUMENT", "INVALID_ARGUMENT"])
    }))
})
