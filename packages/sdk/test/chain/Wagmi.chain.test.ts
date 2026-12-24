import { Awakened as PromiseAwakened, Plan } from "@awakened-fun/sdk"
import { Awakened, Write } from "@awakened-fun/sdk/effect"
import * as Wagmi from "@awakened-fun/sdk/Wagmi"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { http } from "viem"
import { createConfig, mock } from "wagmi"
import { connect, disconnect, switchAccount } from "wagmi/actions"

import { Local } from "../devnet/index.ts"
import { local } from "./clients.test-utils.ts"

// A wagmi app on both chains with two wallets: wagmi's own mock connector, which sends through the node as one of its
// dev accounts, and a client over the config. wagmi's actions are Promise APIs, so the tests call them with
// `Effect.promise`.
const wagmiApp = Effect.gen(function*() {
  const setup = yield* local
  const { base, ethereum } = setup
  const [alice, bob] = [ethereum.accounts[1]!.address, ethereum.accounts[2]!.address]
  const config = createConfig({
    chains: [ethereum.chain, base.chain],
    connectors: [mock({ accounts: [alice] }), mock({ accounts: [bob] })],
    transports: { [ethereum.chainId]: http(ethereum.rpcUrl), [base.chainId]: http(base.rpcUrl) },
    pollingInterval: 50,
    storage: null
  })
  const awakened = Wagmi.fromConfig(config, { publicRpc: false, storage: Plan.memoryStorage() })
  const [asAlice, asBob] = config.connectors

  return { ...setup, config, awakened, alice, bob, asAlice: asAlice!, asBob: asBob! }
})

DevnetTest.layer(Local, { isolate: true })("Wagmi.fromConfig on two chains", (it) => {
  it.effect("has no wallet until a connector connects, nor after it disconnects", () =>
    Effect.gen(function*() {
      const { alice, allowance, approve, asAlice, awakened, config } = yield* wagmiApp
      const send = Write.send(approve(4n)).pipe(Effect.provideService(Awakened.Awakened, awakened))

      const before = yield* Effect.flip(send)
      yield* Effect.promise(() => connect(config, { connector: asAlice }))
      yield* send
      yield* Effect.promise(() => disconnect(config, { connector: asAlice }))
      const after = yield* Effect.flip(send)

      assert.strictEqual(before.reason._tag, "WalletNotConfigured")
      assert.strictEqual(yield* allowance(alice), 4n)
      assert.strictEqual(after.reason._tag, "WalletNotConfigured")
    }))

  it.effect("signs each write as the account connected when it runs, and keys the client by it", () =>
    Effect.gen(function*() {
      const { alice, allowance, approve, asAlice, asBob, awakened, bob, config } = yield* wagmiApp
      const send = (amount: bigint) =>
        Write.send(approve(amount)).pipe(Effect.provideService(Awakened.Awakened, awakened))
      yield* Effect.promise(() => connect(config, { connector: asAlice }))
      yield* Effect.promise(() => connect(config, { connector: asBob }))

      yield* Effect.promise(() => switchAccount(config, { connector: asAlice }))
      const first = PromiseAwakened.cacheKey(awakened)
      yield* send(1n)
      yield* Effect.promise(() => switchAccount(config, { connector: asBob }))
      const second = PromiseAwakened.cacheKey(awakened)
      yield* send(2n)

      assert.deepStrictEqual([first, second], [
        `1:${alice.toLowerCase()}:adapterscan:default`,
        `1:${bob.toLowerCase()}:adapterscan:default`
      ])
      assert.deepStrictEqual([yield* allowance(alice), yield* allowance(bob)], [1n, 2n])
    }))

  it.effect("switches the connected wallet to a write's chain through wagmi", () =>
    Effect.gen(function*() {
      const { alice, allowance, approve, asAlice, awakened, base, config } = yield* wagmiApp
      yield* Effect.promise(() => connect(config, { connector: asAlice }))

      yield* Write.send(approve(6n, base.chainId)).pipe(Effect.provideService(Awakened.Awakened, awakened))

      assert.strictEqual(config.state.chainId, base.chainId)
      assert.strictEqual(yield* allowance(alice, base.chainId), 6n)
    }))
})
