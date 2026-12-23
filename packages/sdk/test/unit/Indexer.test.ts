import { Awakened, ConfigError, Indexer } from "@awakened/sdk"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { http } from "viem"
import { mainnet } from "viem/chains"

const nft = { chainId: 1, address: "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d", tokenId: 92044n } as const

const failure = (indexer?: Indexer.Indexer) => {
  const awakened = Awakened.make({ chain: mainnet, transports: { [mainnet.id]: http("http://127.0.0.1:9") }, indexer })

  return Effect.map(
    Effect.flip(Effect.tryPromise(() => Indexer.getAgents(awakened, { nft }))),
    (error) => error.cause as ConfigError.ConfigError
  )
}

describe("Indexer", () => {
  it.effect("fails for a client without an indexer", () =>
    Effect.gen(function*() {
      assert.strictEqual((yield* failure()).code, "INDEXER_NOT_CONFIGURED")
    }))

  it.effect("keeps an Awakened error an adapter rejects with, and reports any other as unavailable", () =>
    Effect.gen(function*() {
      const own = new ConfigError.ConfigError({ reason: new ConfigError.UnknownChain({ chainId: 1 }) })

      const kept = yield* failure(Indexer.fromPromise({ id: "own", getAgents: () => Promise.reject(own) }))
      const other = yield* failure(
        Indexer.fromPromise({ id: "own", getAgents: () => Promise.reject(new Error("offline")) })
      )

      assert.strictEqual(kept, own)
      assert.strictEqual(other.code, "INDEXER_UNAVAILABLE")
    }))

  // A plain JavaScript adapter that forgets a field must not read as "no agent".
  it.effect("refuses an adapter's answer without the newest agent", () =>
    Effect.gen(function*() {
      const error = yield* failure(
        Indexer.fromPromise({ id: "own", getAgents: () => Promise.resolve({ agentIds: [] } as never) })
      )

      assert.strictEqual(error.code, "INDEXER_RESPONSE_INVALID")
    }))
})
