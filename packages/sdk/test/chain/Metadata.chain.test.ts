import { type AwakenedError, Metadata as PromiseMetadata } from "@awakened-fun/sdk"
import { Awakened, Identity, Metadata, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"

import { nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, sent, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const register = Identity.register({ nft, fileUrl: "" })

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

DevnetTest.layer(Local, { isolate: true })("Metadata", (it) => {
  it.effect("stores text and bytes with a new agent, changes one key and removes another", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)

      const [none, first, second] = yield* Effect.gen(function*() {
        const awakened = yield* Awakened.Awakened
        const read = Effect.all([
          Metadata.get({ nft, key: "mood" }),
          Metadata.get({ nft, key: "raw" }),
          Effect.promise(() => PromiseMetadata.get(awakened, { nft, key: "hex" }))
        ])
        const none = yield* read
        yield* Write.send([
          register,
          Metadata.set({ nft, entries: { mood: "müde", raw: new Uint8Array([0, 255]), hex: "0x01" } })
        ])
        const first = yield* read
        yield* Write.send(Metadata.set({ nft, entries: { mood: "awake", raw: "" } }))

        return [none, first, yield* read]
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(none, [null, null, null])
      assert.deepStrictEqual(first, [
        new Uint8Array([109, 195, 188, 100, 101]),
        new Uint8Array([0, 255]),
        // The text "0x01", not the byte 1.
        new Uint8Array([48, 120, 48, 49])
      ])
      assert.deepStrictEqual(second, [
        new Uint8Array([97, 119, 97, 107, 101]),
        null,
        new Uint8Array([48, 120, 48, 49])
      ])
    }))

  it.effect("refuses the contracts' own keys, no entries, and an agent of somebody else, before the wallet sends", () =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withWallet()
      const refused = (entries: PromiseMetadata.set.Options["entries"]) =>
        code(Write.send(Metadata.set({ nft, entries })))

      const codes = yield* Effect.all([
        refused({ mood: "bored", "agent-binding": "x" }),
        refused({ agentWallet: "x" }),
        refused({}),
        refused({ mood: "bored" }),
        code(Write.send(Metadata.set({
          nft: { chainId: 1, address: "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d", tokenId: 92044n },
          entries: { mood: "bored" }
        })))
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, [
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "NOT_REGISTERED",
        "NOT_HOLDER"
      ])
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))
})
