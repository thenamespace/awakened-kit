import { type AwakenedError, Delegate as PromiseDelegate, Deployments } from "@awakened-fun/sdk"
import { Awakened, Delegate, Identity, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { createWalletClient, encodeFunctionData, http } from "viem"

import { agentAbi, nft as ape, wrappedName } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, mistyped, other, sent, spender, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const fileUrl = "https://example.com/momo.json"
const delegate = other.address

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

// The holder's client, and one that sends as the delegate.
const withDelegate = Effect.gen(function*() {
  const setup = yield* withWallet()
  const { account, ethereum, options } = setup
  yield* holdNft(account.address)
  yield* ethereum.setBalance({ address: delegate, value: 10n ** 18n })

  return {
    ...setup,
    delegateLayer: Awakened.layer({
      ...options,
      wallet: createWalletClient({ account: other, chain: ethereum.chain, transport: http(ethereum.rpcUrl) })
    })
  }
})

DevnetTest.layer(Local, { isolate: true })("Delegate", (it) => {
  it.effect("lets a delegate manage the agent and not the NFT, until the holder removes it", () =>
    Effect.gen(function*() {
      const { account, ethereum, delegateLayer, layer } = yield* withDelegate
      const isAllowed = Effect.provide(Delegate.isAllowed({ nft, address: delegate }), layer)
      const asDelegate = <A, E>(effect: Effect.Effect<A, E, Awakened.Awakened>) => Effect.provide(effect, delegateLayer)
      const move = Write.fromCalls({
        calls: [{
          to: nft.address,
          data: encodeFunctionData({
            abi: agentAbi,
            functionName: "transferFrom",
            args: [account.address, delegate, nft.tokenId]
          })
        }]
      })

      const before = yield* isAllowed
      yield* Effect.provide(Write.send(Delegate.allow({ nft, address: delegate })), layer)
      const during = yield* isAllowed
      const registered = yield* asDelegate(Write.send(Identity.register({ nft, fileUrl: "" })))
      yield* asDelegate(Write.send(Identity.setFileUrl({ nft, fileUrl })))
      const moved = yield* asDelegate(code(Write.send(move)))
      yield* Effect.provide(Write.send(Delegate.remove({ nft, address: delegate })), layer)
      const refused = yield* asDelegate(code(Write.send(Identity.setFileUrl({ nft, fileUrl: "" }))))

      const changed = yield* ethereum.use((client) =>
        client.readContract({
          address: Deployments.ethereum.contracts.adapter,
          abi: agentAbi,
          functionName: "tokenURI",
          args: [registered.value.agentId]
        })
      )
      assert.deepStrictEqual([before, during, yield* isAllowed], [false, true, false])
      assert.strictEqual(changed, fileUrl)
      assert.deepStrictEqual([moved, refused], ["CONTRACT_REVERTED", "NOT_HOLDER"])
    }))

  it.effect("ends when the NFT is sold", () =>
    Effect.gen(function*() {
      const { layer } = yield* withDelegate
      const awakened = yield* Effect.provide(Awakened.Awakened, layer)
      const isAllowed = Effect.promise(() => PromiseDelegate.isAllowed(awakened, { nft, address: delegate }))
      yield* Effect.provide(Write.send(Delegate.allow({ nft, address: delegate })), layer)

      const before = yield* isAllowed
      yield* holdNft(spender)

      assert.deepStrictEqual([before, yield* isAllowed], [true, false])
    }))

  it.effect("refuses another sender than the holder, a token many hold and a wrong address, before the wallet sends", () =>
    Effect.gen(function*() {
      const { delegateLayer, layer, wallet } = yield* withDelegate
      yield* Effect.provide(Write.send(Delegate.allow({ nft, address: delegate })), layer)
      const sends = sent(wallet.requests).length
      const allow = (options: Partial<PromiseDelegate.Selection>) =>
        code(Write.send(Delegate.allow({ nft, address: spender, ...options })))

      const codes = [
        // The delegate itself: its own delegation would land and count for nothing.
        yield* Effect.provide(allow({}), delegateLayer),
        yield* Effect.provide(allow({ nft: { chainId: 1, ...wrappedName } }), layer),
        yield* Effect.provide(allow({ address: "0x0000000000000000000000000000000000000000" }), layer),
        yield* Effect.provide(allow({ address: mistyped }), layer)
      ]

      assert.deepStrictEqual(codes, ["NOT_HOLDER", "NO_SINGLE_OWNER", "INVALID_ARGUMENT", "INVALID_ARGUMENT"])
      assert.strictEqual(sent(wallet.requests).length, sends)
    }))
})
