import { Plan, type Write as PromiseWrite } from "@awakened-fun/sdk"
import { Awakened, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import type { SafeWalletOptions } from "devnet/viem"
import { DevnetTest } from "devnet/vitest/effect"
import { Deferred, Effect, Exit, Fiber } from "effect"

import { Local } from "../devnet/index.ts"
import { local, nodeBehind } from "./clients.test-utils.ts"

// A Safe owned by two dev accounts and a client that signs through its wallet, which answers a send with a
// `safeTxHash` as Safe{Wallet} does.
const withSafe = Effect.fnUntraced(function*(options: Omit<SafeWalletOptions, "owners">) {
  const setup = yield* local
  const { ethereum } = setup
  const [alice, bob] = [ethereum.accounts[1]!, ethereum.accounts[2]!]
  const safe = yield* ethereum.safeWallet({ owners: [alice, bob], ...options })
  const layer = Awakened.layer({ ...setup.options, wallet: safe.client, storage: Plan.memoryStorage() })

  return { ...setup, bob, safe, layer }
})

DevnetTest.layer(Local, { isolate: true })("Write.send from a Safe", (it) => {
  it.effect("resolves to the transaction that executed it when one owner is enough", () =>
    Effect.gen(function*() {
      const { allowance, approve, layer, safe } = yield* withSafe({ threshold: 1, autoExecute: true })
      const events: Array<string> = []

      const result = yield* Write.send(approve(1n), { onStep: (event) => events.push(event.status) }).pipe(
        Effect.provide(layer)
      )

      assert.deepStrictEqual(events, ["awaiting-signatures", "submitted", "confirmed"])
      assert.strictEqual(result.receipts.at(-1)?.transactionHash, result.hash)
      assert.strictEqual(yield* allowance(safe.address), 1n)
    }))

  it.effect("waits for the owners to sign a batch, then resolves to its execution", () =>
    Effect.gen(function*() {
      const { allowance, approve, bob, layer, safe } = yield* withSafe({ threshold: 2, autoExecute: true })
      const awaiting = yield* Deferred.make<PromiseWrite.Write.Event>()

      const fiber = yield* Effect.forkChild(
        Write.send([approve(1n), approve(2n)], {
          onStep: (event) => {
            if (event.status === "awaiting-signatures") Deferred.doneUnsafe(awaiting, Exit.succeed(event))
          }
        }).pipe(Effect.provide(layer))
      )
      const event = yield* Deferred.await(awaiting)
      const { transactionHash } = yield* safe.confirm(event.safeTxHash!, bob.address)
      const result = yield* Fiber.join(fiber)

      assert.strictEqual(event.threshold, 2)
      assert.strictEqual(result.hash, transactionHash)
      assert.strictEqual(yield* allowance(safe.address), 2n)
    }))

  it.effect("waits for the same Safe transaction on resume instead of proposing it again", () =>
    Effect.gen(function*() {
      const { approve, bob, layer, safe } = yield* withSafe({ threshold: 2, autoExecute: true })
      const awaiting = yield* Deferred.make<PromiseWrite.Write.Event>()
      const fiber = yield* Effect.forkChild(
        Write.send(approve(1n), {
          onStep: (event) => {
            if (event.status === "awaiting-signatures") Deferred.doneUnsafe(awaiting, Exit.succeed(event))
          }
        }).pipe(Effect.provide(layer))
      )
      const event = yield* Deferred.await(awaiting)
      yield* Fiber.interrupt(fiber)
      const { transactionHash } = yield* safe.confirm(event.safeTxHash!, bob.address)

      const result = yield* Write.resume({ id: event.planId }).pipe(Effect.provide(layer))

      assert.strictEqual(result.hash, transactionHash)
      assert.deepStrictEqual(safe.pending, [])
    }))

  it.effect("proposes nothing again when the chain does not say that the signer is a Safe", () =>
    Effect.gen(function*() {
      const { approve, ethereum, layer, options, safe } = yield* withSafe({ threshold: 2 })
      const timedOut = yield* Effect.flip(Write.send(approve(1n), { safeTimeout: 100 })).pipe(Effect.provide(layer))
      const progress = yield* Write.getProgress({ id: timedOut.planId ?? "" }).pipe(Effect.provide(layer))
      const failing = Awakened.layer({
        ...options,
        wallet: safe.client,
        storage: Plan.memoryStorage(),
        transports: nodeBehind(ethereum, ({ method }) => {
          if (method === "eth_getCode") throw Object.assign(new Error("limit"), { code: -32005 })
        })
      })

      const error = yield* Effect.flip(Write.resume(progress)).pipe(Effect.provide(failing))

      assert.strictEqual(error.reason._tag, "RateLimited")
      assert.lengthOf(safe.pending, 1)
    }))

  it.effect("fails with SafeExecutionFailed when the Safe executes a call that fails", () =>
    Effect.gen(function*() {
      // With `safeTxGas` a Safe logs `ExecutionFailure` instead of reverting.
      const { layer, overspend, safe } = yield* withSafe({ threshold: 1, autoExecute: true, safeTxGas: 500_000n })

      const error = yield* Effect.flip(Write.send(overspend, { simulate: false })).pipe(Effect.provide(layer))

      assert.deepInclude(error.reason, { _tag: "SafeExecutionFailed", safe: safe.address })
    }))

  it.effect("fails with ReceiptTimeout naming the Safe transaction when the owners do not sign in time", () =>
    Effect.gen(function*() {
      const { approve, layer, safe } = yield* withSafe({ threshold: 2 })

      const error = yield* Effect.flip(Write.send(approve(1n), { safeTimeout: 300 })).pipe(Effect.provide(layer))

      assert.deepInclude(error.reason, { _tag: "ReceiptTimeout", safeTxHash: safe.pending[0]?.safeTxHash })
    }))
})
