import { type AwakenedError, Plan } from "@awakened/sdk"
import { Awakened, Delegate, NftWallet, Write } from "@awakened/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { createWalletClient, custom, encodeAbiParameters, erc1271Abi, hashMessage, hashTypedData, type Hex } from "viem"

import { moreTokenIds, nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, local, other, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const [second] = moreTokenIds
const message = "Log in to example.com"
const order = {
  domain: { name: "Shop", version: "1", chainId: 1, verifyingContract: "0x00000000000000000000000000000000000000aa" },
  types: { Order: [{ name: "price", type: "uint256" }] },
  primaryType: "Order",
  message: { price: 5n }
} as const

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

const withNft = Effect.fnUntraced(function*() {
  const setup = yield* withWallet()
  yield* holdNft(setup.account.address)
  const address = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(setup.layer))

  return { ...setup, address }
})

DevnetTest.layer(Local, { isolate: true })("NftWallet.signMessage", (it) => {
  it.effect("signs text and typed data that a contract accepts, before the wallet exists and after", () =>
    Effect.gen(function*() {
      const { address, ethereum, layer } = yield* withNft()
      const sign = Effect.all([
        NftWallet.signMessage({ nft, message }),
        NftWallet.signTypedData({ nft, typedData: order })
      ]).pipe(Effect.provide(layer))

      const [text, typed] = yield* sign
      // Apps check it with viem or the like, which creates the wallet first (ERC-6492).
      const before = yield* ethereum.use((client) =>
        Promise.all([
          client.verifyMessage({ address, message, signature: text }),
          client.verifyTypedData({ address, ...order, signature: typed })
        ])
      )
      yield* Write.send(NftWallet.create({ nft })).pipe(Effect.provide(layer))
      const [textNow, typedNow] = yield* sign
      // A token or a market asks the wallet itself (ERC-1271).
      const ask = (hash: Hex, signature: Hex) =>
        ethereum.use((client) =>
          client.readContract({ address, abi: erc1271Abi, functionName: "isValidSignature", args: [hash, signature] })
        )
      const after = [yield* ask(hashMessage(message), textNow), yield* ask(hashTypedData(order), typedNow)]

      assert.deepStrictEqual(before, [true, true])
      assert.deepStrictEqual(after, ["0x1626ba7e", "0x1626ba7e"])
    }))

  it.effect("signs when a Safe holds the NFT", () =>
    Effect.gen(function*() {
      const { ethereum, options } = yield* local
      const [owner] = [ethereum.accounts[1]!]
      const safe = yield* ethereum.safeWallet({ owners: [owner], threshold: 1, autoExecute: true })
      yield* holdNft(safe.address)
      // A Safe's owners sign its message, as Safe{Wallet} asks them to.
      const wallet = createWalletClient({
        account: safe.address,
        chain: ethereum.chain,
        transport: custom({
          request: (request: { readonly method: string; readonly params?: unknown }) =>
            request.method === "personal_sign"
              ? owner.signTypedData({
                domain: { chainId: 1, verifyingContract: safe.address },
                types: { SafeMessage: [{ name: "message", type: "bytes" }] },
                primaryType: "SafeMessage",
                message: { message: encodeAbiParameters([{ type: "bytes32" }], [hashMessage(message)]) }
              })
              : safe.provider.request(request as never)
        })
      })
      const layer = Awakened.layer({ ...options, wallet, storage: Plan.memoryStorage() })

      const isValid = yield* Effect.gen(function*() {
        const signature = yield* NftWallet.signMessage({ nft, message })

        return yield* NftWallet.isValidSignature({ nft, hash: hashMessage(message), signature })
      }).pipe(Effect.provide(layer))

      assert.isTrue(isValid)
    }))

  // Some wallets end a signature with 0 or 1. The NFT's wallet takes a 0 for a contract's signature.
  it.effect("accepts a wallet that ends its signatures with 0 and 1", () =>
    Effect.gen(function*() {
      const { account, address, ethereum, options, wallet } = yield* withNft()
      const old = createWalletClient({
        account: account.address,
        chain: ethereum.chain,
        transport: custom({
          request: async (request: { readonly method: string; readonly params?: unknown }) => {
            const answer = await wallet.provider.request(request as never) as Hex

            return request.method === "personal_sign"
              ? `${answer.slice(0, -2)}${answer.endsWith("1b") ? "00" : "01"}`
              : answer
          }
        })
      })
      // One of these ends with 0, and one with 1.
      const messages = ["a", "b", "c", "d", "e", "f", "g", "h"]

      const signatures = yield* Effect.forEach(messages, (text) => NftWallet.signMessage({ nft, message: text })).pipe(
        Effect.provide(Awakened.layer({ ...options, wallet: old }))
      )
      const valid = yield* ethereum.use((client) =>
        Promise.all(messages.map((text, index) =>
          client.verifyMessage({ address, message: text, signature: signatures[index] ?? "0x" })
        ))
      )

      assert.deepStrictEqual(
        valid,
        messages.map(() =>
          true
        )
      )
    }))

  it.effect("asks nobody but who the wallet obeys", () =>
    Effect.gen(function*() {
      const { ethereum, layer, options } = yield* withNft()
      yield* Write.send(Delegate.allow({ nft, address: other.address })).pipe(Effect.provide(layer))
      const wallet = ethereum.wallet(other)

      const refused = yield* code(NftWallet.signMessage({ nft, message })).pipe(
        Effect.provide(Awakened.layer({ ...options, wallet: wallet.client }))
      )

      assert.strictEqual(refused, "NOT_HOLDER")
      assert.notInclude(wallet.requests, "personal_sign")
    }))

  it.effect("fails with InvalidArgument for typed data that does not fit its types", () =>
    Effect.gen(function*() {
      const { layer } = yield* withNft()
      const broken = { ...order, message: { price: "five" as unknown as bigint } }

      assert.strictEqual(
        yield* code(NftWallet.signTypedData({ nft, typedData: broken })).pipe(Effect.provide(layer)),
        "INVALID_ARGUMENT"
      )
    }))
})

DevnetTest.layer(Local, { isolate: true })("NftWallet.isValidSignature", (it) => {
  it.effect("refuses another message, another NFT's wallet, and the seller's signature after a sale", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withNft()
      yield* holdNft(other.address, { address: ape.address, tokenId: second })
      const hash = hashMessage(message)

      const answers = yield* Effect.gen(function*() {
        const signature = yield* NftWallet.signMessage({ nft, message })
        const plain = yield* Effect.promise(() => account.signMessage({ message }))
        const before = [
          yield* NftWallet.isValidSignature({ nft, hash, signature }),
          // The holder's own signature, without the SDK.
          yield* NftWallet.isValidSignature({ nft, hash, signature: plain }),
          yield* NftWallet.isValidSignature({ nft, hash: hashMessage("Pay"), signature }),
          yield* NftWallet.isValidSignature({ nft: { ...nft, tokenId: second }, hash, signature: plain })
        ]
        yield* holdNft(other.address)

        return [...before, yield* NftWallet.isValidSignature({ nft, hash, signature })]
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(answers, [true, true, false, false, false])
    }))
})
