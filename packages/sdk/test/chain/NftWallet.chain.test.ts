import { NftWallet as PromiseNftWallet } from "@awakened-fun/sdk"
import { Awakened, Identity, NftWallet, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"

import { agentAbi, nft as ape, wrappedName } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, sent, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const

DevnetTest.layer(Local, { isolate: true })("NftWallet", (it) => {
  it.effect("creates a wallet the holder controls, in one batch with the identity", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, wallet } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)
      const address = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(layer))
      const before = yield* NftWallet.isCreated({ nft }).pipe(Effect.provide(layer))

      const { value: [, created] } = yield* Write.send([
        Identity.register({ nft, fileUrl: "https://example.com/momo.json" }),
        NftWallet.create({ nft })
      ]).pipe(Effect.provide(layer))

      const owner = yield* ethereum.use((client) =>
        client.readContract({ address: created.address, abi: agentAbi, functionName: "owner" })
      )
      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(layer))
      const after = yield* Effect.promise(() => PromiseNftWallet.isCreated(awakened, { nft }))
      assert.deepStrictEqual(sent(wallet.requests), ["wallet_sendCalls"])
      assert.strictEqual(created.address, address)
      assert.strictEqual(owner, account.address)
      assert.deepStrictEqual([before, after], [false, true])
    }))

  it.effect("creates a wallet for somebody else's NFT, and again without changing it", () =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet()
      const create = Write.send(NftWallet.create({ nft })).pipe(Effect.provide(layer))

      const first = yield* create
      const second = yield* create

      assert.deepStrictEqual(second.value, first.value)
      assert.isTrue(yield* NftWallet.isCreated({ nft }).pipe(Effect.provide(layer)))
    }))

  it.effect("has another wallet per salt", () =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet()
      const salt = `0x${"1".padStart(64, "0")}` as const
      yield* Write.send(NftWallet.create({ nft, salt })).pipe(Effect.provide(layer))

      const created = yield* Effect.all([NftWallet.isCreated({ nft }), NftWallet.isCreated({ nft, salt })]).pipe(
        Effect.provide(layer)
      )

      assert.deepStrictEqual(created, [false, true])
    }))

  it.effect("refuses a token many people can hold", () =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet()
      const name = { chainId: 1, ...wrappedName }

      const errors = yield* Effect.all([
        Effect.flip(NftWallet.getAddress({ nft: name })),
        Effect.flip(Write.send(NftWallet.create({ nft: name })))
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(errors.map((error) => error.code), ["NO_SINGLE_OWNER", "NO_SINGLE_OWNER"])
    }))
})
