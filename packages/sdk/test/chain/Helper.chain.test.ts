import { type AwakenedError, Deployments, Helper as PromiseHelper } from "@awakened/sdk"
import { Awakened, Helper, Identity, Write } from "@awakened/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { createWalletClient, encodeFunctionData, http } from "viem"

import { agentAbi, nft as ape, wrappedName } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, other, sent, spender, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const fileUrl = "https://example.com/momo.json"
const helper = other.address

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

// The holder's client, and one that sends as the helper.
const withHelper = Effect.gen(function*() {
  const setup = yield* withWallet()
  const { account, ethereum, options } = setup
  yield* holdNft(account.address)
  yield* ethereum.setBalance({ address: helper, value: 10n ** 18n })

  return {
    ...setup,
    helperLayer: Awakened.layer({
      ...options,
      wallet: createWalletClient({ account: other, chain: ethereum.chain, transport: http(ethereum.rpcUrl) })
    })
  }
})

DevnetTest.layer(Local, { isolate: true })("Helper", (it) => {
  it.effect("lets a helper manage the agent and not the NFT, until the holder removes it", () =>
    Effect.gen(function*() {
      const { account, ethereum, helperLayer, layer } = yield* withHelper
      const isAllowed = Effect.provide(Helper.isAllowed({ nft, address: helper }), layer)
      const asHelper = <A, E>(effect: Effect.Effect<A, E, Awakened.Awakened>) => Effect.provide(effect, helperLayer)
      const move = Write.fromCalls({
        calls: [{
          to: nft.address,
          data: encodeFunctionData({
            abi: agentAbi,
            functionName: "transferFrom",
            args: [account.address, helper, nft.tokenId]
          })
        }]
      })

      const before = yield* isAllowed
      yield* Effect.provide(Write.send(Helper.allow({ nft, address: helper })), layer)
      const during = yield* isAllowed
      const registered = yield* asHelper(Write.send(Identity.register({ nft, fileUrl: "" })))
      yield* asHelper(Write.send(Identity.setFileUrl({ nft, fileUrl })))
      const moved = yield* asHelper(code(Write.send(move)))
      yield* Effect.provide(Write.send(Helper.remove({ nft, address: helper })), layer)
      const refused = yield* asHelper(code(Write.send(Identity.setFileUrl({ nft, fileUrl: "" }))))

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
      const { layer } = yield* withHelper
      const awakened = yield* Effect.provide(Awakened.Awakened, layer)
      const isAllowed = Effect.promise(() => PromiseHelper.isAllowed(awakened, { nft, address: helper }))
      yield* Effect.provide(Write.send(Helper.allow({ nft, address: helper })), layer)

      const before = yield* isAllowed
      yield* holdNft(spender)

      assert.deepStrictEqual([before, yield* isAllowed], [true, false])
    }))

  it.effect("refuses another sender than the holder, a token many hold and a wrong address, before the wallet sends", () =>
    Effect.gen(function*() {
      const { helperLayer, layer, wallet } = yield* withHelper
      yield* Effect.provide(Write.send(Helper.allow({ nft, address: helper })), layer)
      const sends = sent(wallet.requests).length
      const allow = (options: Partial<PromiseHelper.Selection>) =>
        code(Write.send(Helper.allow({ nft, address: spender, ...options })))

      const codes = [
        // The helper itself: its own delegation would land and count for nothing.
        yield* Effect.provide(allow({}), helperLayer),
        yield* Effect.provide(allow({ nft: { chainId: 1, ...wrappedName } }), layer),
        yield* Effect.provide(allow({ address: "0x0000000000000000000000000000000000000000" }), layer)
      ]

      assert.deepStrictEqual(codes, ["NOT_HOLDER", "NO_SINGLE_OWNER", "INVALID_ARGUMENT"])
      assert.strictEqual(sent(wallet.requests).length, sends)
    }))
})
