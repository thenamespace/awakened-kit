import { Plan } from "@awakened-fun/sdk"
import { Awakened, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect, Fiber, Queue } from "effect"
import { type Address, type Hex, hexToBigInt, hexToNumber, http } from "viem"

import { Local } from "../devnet/index.ts"
import { local, spender, withWallet } from "./clients.test-utils.ts"

interface Pending {
  readonly to: Address
  readonly input: Hex
  readonly nonce: Hex
  readonly gas: Hex
  readonly maxFeePerGas: Hex
}

DevnetTest.layer(Local, { isolate: true })("Write.resume", (it) => {
  it.effect("sends what was not sent before the page closed, and only that", () =>
    Effect.gen(function*() {
      const { account, allowance, approve, ethereum, nonce, options } = yield* local
      const storage = Plan.memoryStorage()
      // Without atomic batches each write is a transaction: the first page's holder approves one of the two.
      const page = (rejectAfter: number | undefined) =>
        Awakened.layer({
          ...options,
          wallet: ethereum.wallet(account, { atomic: false, rejectAfter }).client,
          storage
        })
      const before = yield* nonce()

      const stopped = yield* Effect.flip(Write.send([approve(1n), approve(2n)])).pipe(Effect.provide(page(1)))
      const between = yield* allowance()
      const events: Array<string> = []
      const resumed = yield* Write.resume({ id: stopped.planId ?? "" }, {
        onStep: (event) => events.push(`${event.step.id}:${event.status}`)
      }).pipe(Effect.provide(page(undefined)))

      assert.strictEqual(stopped.reason._tag, "UserRejected")
      assert.strictEqual(between, 1n)
      assert.strictEqual(yield* allowance(), 2n)
      assert.strictEqual(yield* nonce(), before + 2)
      assert.strictEqual(resumed.hashes.length, 2)
      assert.deepStrictEqual(events, ["0.calls:confirmed", "1.calls:submitted", "1.calls:confirmed"])
    }))

  it.effect("confirms a finished plan without sending it again", () =>
    Effect.gen(function*() {
      const { approve, layer, nonce } = yield* withWallet({ atomic: true })

      const { again, first, between } = yield* Effect.gen(function*() {
        const first = yield* Write.send([approve(1n), approve(2n)])
        const between = yield* nonce()

        return { first, between, again: yield* Write.resume({ id: first.plan.id }) }
      }).pipe(Effect.provide(layer))

      assert.strictEqual(yield* nonce(), between)
      assert.deepStrictEqual([...new Set(again.hashes)], [...first.hashes])
    }))

  it.effect("confirms a step the wallet sped up instead of sending it again", () =>
    Effect.gen(function*() {
      const { account, approve, ethereum, nonce, options, overspend } = yield* local
      // The pending transaction as the write's receipt wait first reads it: only then can it see a replacement.
      const seen = yield* Queue.unbounded<Pending>()
      const layer = Awakened.layer({
        ...options,
        account,
        storage: Plan.memoryStorage(),
        transports: {
          1: http(ethereum.rpcUrl, {
            onFetchResponse: async (response) => {
              const { result } = await response.clone().json() as {
                readonly result?: Partial<Pending> & { readonly blockNumber?: Hex | null }
              }
              const { blockNumber, to, input, nonce, gas, maxFeePerGas } = result ?? {}
              if (
                blockNumber === null && to !== undefined && input !== undefined && nonce !== undefined
                && gas !== undefined && maxFeePerGas !== undefined
              ) {
                Queue.offerUnsafe(seen, { to, input, nonce, gas, maxFeePerGas })
              }
            }
          })
        }
      })
      const before = yield* nonce()

      // The second step reverts, so the send stops after the first, and so does the resume.
      const { failed, replacement } = yield* Effect.gen(function*() {
        yield* ethereum.use((client) => client.setAutomine(false))
        const fiber = yield* Effect.forkChild(
          Effect.flip(Write.send([approve(1n), overspend], { simulate: false })).pipe(Effect.provide(layer))
        )
        const pending = yield* Queue.take(seen)
        // The gas limit is kept: an estimate against the pending state would be too low.
        const replacement = yield* ethereum.use((client) =>
          client.sendTransaction({
            account,
            to: pending.to,
            data: pending.input,
            nonce: hexToNumber(pending.nonce),
            gas: hexToBigInt(pending.gas),
            maxFeePerGas: hexToBigInt(pending.maxFeePerGas) * 2n,
            maxPriorityFeePerGas: hexToBigInt(pending.maxFeePerGas)
          })
        )
        yield* ethereum.mine()

        return { failed: yield* Fiber.join(fiber), replacement }
      }).pipe(Effect.ensuring(Effect.ignore(ethereum.use((client) => client.setAutomine(true)))))
      const id = failed.planId ?? ""
      const events: Array<string> = []
      yield* Effect.flip(
        Write.resume({ id }, { onStep: (event) => events.push(`${event.step.id}:${event.status}`) })
      ).pipe(Effect.provide(layer))
      const progress = yield* Write.getProgress({ id }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(progress.submitted["0.calls"], [replacement])
      assert.deepStrictEqual(events, ["0.calls:confirmed", "1.calls:failed"])
      assert.strictEqual(yield* nonce(), before + 1)
    }))

  it.effect("names the calls a partly landed batch landed, and never sends them again", () =>
    Effect.gen(function*() {
      const { allowance, approve, layer, nonce, overspend } = yield* withWallet({ atomic: false, paymaster: true })
      const paymaster = { url: "https://paymaster.example" }
      const before = yield* nonce()

      const { error, resumed } = yield* Effect.gen(function*() {
        const plan = yield* Write.prepare([approve(1n), overspend, approve(2n)])
        // One step, so its three calls go as one batch.
        const [step] = plan.steps
        const joined = { ...plan, steps: [{ ...step!, calls: plan.calls }] }
        const error = yield* Effect.flip(Write.send(joined, { simulate: false, paymaster }))

        return { error, resumed: yield* Effect.flip(Write.resume({ id: plan.id }, { simulate: false, paymaster })) }
      }).pipe(Effect.provide(layer))

      assert.strictEqual(error.reason._tag, "BundlePartiallyLanded")
      assert.strictEqual(resumed.reason._tag, "BundlePartiallyLanded")
      assert.strictEqual(yield* nonce(), before + 1)
      assert.strictEqual(yield* allowance(), 1n)
    }))

  it.effect("continues a routed plan only through its route, following the step's reference", () =>
    Effect.gen(function*() {
      const { account, approve, ethereum, layer } = yield* withWallet()
      let sends = 0
      const relay = Write.via({
        id: "relay",
        send: (step) =>
          Effect.suspend(() => {
            sends++
            const [call] = step.calls

            return ethereum.send({ account, to: call!.to, data: call!.data })
          }).pipe(Effect.map(({ hash }) => hash)),
        status: (reference) => Effect.succeed({ status: "success" as const, hashes: [reference as Hex] })
      })

      const { progress, refused, resumed, result } = yield* Effect.gen(function*() {
        const result = yield* Write.send(approve(1n), { via: relay })
        const progress = yield* Write.getProgress({ id: result.plan.id })
        const unconfirmed = { ...progress, status: "pending" as const, submitted: {} }

        return {
          result,
          progress,
          refused: yield* Effect.flip(Write.resume(unconfirmed)),
          resumed: yield* Write.resume(unconfirmed, { via: relay })
        }
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(progress.references, { calls: result.hash })
      assert.strictEqual(refused.reason._tag, "PlanRouteRequired")
      assert.deepStrictEqual(resumed.hashes, result.hashes)
      assert.strictEqual(sends, 1)
    }))

  it.effect("reconciles a step with a transaction sent elsewhere, refusing one that is not the step's", () =>
    Effect.gen(function*() {
      const { account, approve, ethereum, layer } = yield* withWallet()
      const write = approve(1n)

      const { own, reconciled, refused } = yield* Effect.gen(function*() {
        const { plan } = yield* Write.send(write)
        const [call] = plan.calls
        const own = yield* ethereum.send({ account, to: call!.to, data: call!.data })
        const unrelated = yield* ethereum.send({ account: ethereum.accounts[1]!, to: spender, value: 1n })
        const reconcile = (hash: Hex) => Write.reconcile({ id: plan.id, step: "calls", hash })

        return { own, refused: yield* Effect.flip(reconcile(unrelated.hash)), reconciled: yield* reconcile(own.hash) }
      }).pipe(Effect.provide(layer))

      assert.deepInclude(refused.reason, { _tag: "InvalidArgument", argument: "hash" })
      assert.deepStrictEqual(reconciled.submitted, { calls: [own.hash] })
    }))
})
