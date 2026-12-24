import { ChainError } from "@awakened-fun/sdk"
import { iterate, run } from "@awakened-fun/sdk/internal/run"
import { assert, describe, expect, it } from "@effect/vitest"
import { Data, Deferred, Effect, Stream } from "effect"
import { inspect } from "node:util"
import { HttpRequestError } from "viem"

class Refused extends Data.TaggedError("Refused")<{}> {}

describe("run", () => {
  it("resolves with the effect's value", async () => {
    assert.strictEqual(await run(Effect.succeed(1)), 1)
  })

  it("rejects with the identical error instance the effect fails with", async () => {
    const error = new Refused()

    await expect(run(Effect.fail(error))).rejects.toBe(error)
  })

  // `console.error` prints what `inspect` returns.
  it("logs an Awakened error with its message and the function that made the call, without the RPC's URL", async () => {
    // Fails later, as a request does: the stack of the call is gone by then.
    const failing = Effect.andThen(
      Effect.yieldNow,
      Effect.suspend(() =>
        Effect.fail(
          new ChainError.ChainError({
            reason: new ChainError.RpcTimeout({ cause: new Error("https://rpc.example/v2/sk_0123456789abcdef") })
          })
        )
      )
    )
    const loadAgentPage = async () => await run(failing)
    const watchAgent = async () => {
      for await (const event of iterate(Stream.fromEffect(failing))) return event
    }

    const logs = await Promise.all([loadAgentPage(), watchAgent()].map((call) => call.then(inspect, inspect)))

    assert.include(logs[0], "ChainError: The RPC request timed out")
    assert.include(logs[0], "loadAgentPage")
    assert.include(logs[1], "watchAgent")
    assert.notInclude(logs[0], "sk_0123456789abcdef")
  })

  it("rejects with a defect as it was thrown", async () => {
    const defect = new TypeError("bug")

    await expect(run(Effect.die(defect))).rejects.toBe(defect)
  })

  it("rejects with the Awakened error a viem error that escaped as a defect stands for", async () => {
    const defect = new HttpRequestError({ url: "https://rpc.example", status: 503 })

    const error = await run(Effect.die(defect)).catch((error: unknown) => error)

    assert.isTrue(ChainError.isChainError(error))
    assert.strictEqual(Reflect.get(error as object, "cause").cause, defect)
  })

  it("rejects with the signal's reason and runs nothing when the signal is already aborted", async () => {
    const controller = new AbortController()
    const reason = new Error("stopped")
    let ran = false
    controller.abort(reason)

    await expect(run(Effect.sync(() => (ran = true)), { signal: controller.signal })).rejects.toBe(reason)
    assert.isFalse(ran)
  })

  it("rejects with the signal's reason when the signal aborts a running effect", async () => {
    const controller = new AbortController()
    const reason = new Error("stopped")
    const started = Effect.runSync(Deferred.make<void>())

    const pending = run(Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never)), {
      signal: controller.signal
    })
    await Effect.runPromise(Deferred.await(started))
    controller.abort(reason)

    await expect(pending).rejects.toBe(reason)
  })
})
