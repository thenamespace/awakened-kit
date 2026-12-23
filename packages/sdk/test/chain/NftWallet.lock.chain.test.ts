import type { AwakenedError, NftWallet as PromiseNftWallet } from "@awakened-fun/sdk"
import { Awakened, NftWallet, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { encodeAbiParameters, encodeFunctionData, keccak256, toHex, zeroHash } from "viem"

import { moreTokenIds, nft as ape, usdc, usdcAbi } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, other, spender, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const [second] = moreTokenIds
const day = 86_400_000

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

const withNft = Effect.fnUntraced(function*() {
  const setup = yield* withWallet({ atomic: true })
  const { account, ethereum, layer } = setup
  yield* holdNft(account.address)
  const address = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(layer))
  yield* ethereum.setBalance({ address, value: 10n ** 18n })
  const now = Effect.map(ethereum.use((client) => client.getBlock()), ({ timestamp }) => Number(timestamp) * 1000)

  return { ...setup, address, now }
})

DevnetTest.layer(Local, { isolate: true })("NftWallet.lock", (it) => {
  it.effect("stops sends until its end, and another lock", () =>
    Effect.gen(function*() {
      const { ethereum, layer, now } = yield* withNft()
      const start = yield* now
      const send = Write.send(NftWallet.send({ nft, to: spender, value: 1n }))

      yield* Effect.gen(function*() {
        const before = yield* NftWallet.getLock({ nft })
        const { value: { until } } = yield* Write.send(NftWallet.lock({ nft, days: 7 }))
        const during = yield* NftWallet.getLock({ nft })
        const error = yield* Effect.flip(send)
        const again = yield* code(Write.send(NftWallet.lock({ nft, days: 30 })))
        yield* ethereum.clock.advance("7 days")
        yield* send
        const after = yield* NftWallet.getLock({ nft })

        assert.deepStrictEqual([before, during, after], [null, until, null])
        assert.isAtLeast(until.getTime(), start + 7 * day)
        assert.isBelow(until.getTime(), start + 7 * day + 60_000)
        assert.deepInclude(error.reason, { code: "NFT_WALLET_LOCKED", until })
        assert.strictEqual(again, "NFT_WALLET_LOCKED")
      }).pipe(Effect.provide(layer))
    }))

  it.effect("takes a date, and a year at most", () =>
    Effect.gen(function*() {
      const { layer, now } = yield* withNft()
      const start = yield* now
      const refused = (options: Pick<PromiseNftWallet.lock.Options, "days" | "until">) =>
        code(Write.send(NftWallet.lock({ nft, ...options } as PromiseNftWallet.lock.Options)))
      const until = new Date(start + 365 * day)

      yield* Effect.gen(function*() {
        const codes = [
          yield* refused({ days: 0 }),
          yield* refused({ days: 366 }),
          yield* refused({ days: Number.NaN }),
          yield* refused({ until: new Date(start - day) }),
          yield* refused({ until: new Date(start + 366 * day) })
        ]
        yield* Write.send(NftWallet.lock({ nft, until }))

        assert.deepStrictEqual(codes, [
          "INVALID_ARGUMENT",
          "INVALID_ARGUMENT",
          "INVALID_ARGUMENT",
          "INVALID_ARGUMENT",
          "INVALID_ARGUMENT"
        ])
        assert.deepStrictEqual(yield* NftWallet.getLock({ nft }), until)
      }).pipe(Effect.provide(layer))
    }))

  it.effect("obeys the holder at the end, not the wallet that holds the NFT", () =>
    Effect.gen(function*() {
      const { address, layer, options } = yield* withNft()
      const inner = { ...nft, tokenId: second }
      yield* holdNft(address, { address: ape.address, tokenId: second })
      yield* Write.send(NftWallet.create({ nft })).pipe(Effect.provide(layer))
      const lock = NftWallet.lock({ nft: inner, days: 1 })

      const codes = [
        yield* code(Write.send(lock)).pipe(Effect.provide(Awakened.layer({ ...options, account: other }))),
        yield* code(Write.send(lock, { via: NftWallet.via({ nft }) })).pipe(Effect.provide(layer))
      ]
      yield* Write.send(lock).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, ["NOT_HOLDER", "NOT_HOLDER"])
      assert.isNotNull(yield* NftWallet.getLock({ nft: inner }).pipe(Effect.provide(layer)))
    }))

  it.effect("fails for a wallet contract without a lock", () =>
    Effect.gen(function*() {
      const { layer } = yield* withNft()

      const refused = yield* code(Write.send(NftWallet.lock({ nft, days: 1, implementation: usdc }))).pipe(
        Effect.provide(layer)
      )

      assert.strictEqual(refused, "NOT_SUPPORTED_BY_WALLET")
    }))

  // What the docs of `lock` warn about. If this fails, the warning is wrong.
  it.effect("does not stop a payment the holder signs", () =>
    Effect.gen(function*() {
      const { address, ethereum, layer, now } = yield* withNft()
      // USDC keeps balances in its storage slot 9.
      const slot = keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [address, 9n]))
      yield* ethereum.use((client) =>
        client.setStorageAt({ address: usdc, index: slot, value: toHex(100_000_000n, { size: 32 }) })
      )
      yield* Write.send(NftWallet.lock({ nft, days: 7 })).pipe(Effect.provide(layer))
      const validBefore = BigInt((yield* now) / 1000 + 3600)

      const signature = yield* NftWallet.signTypedData({
        nft,
        typedData: {
          domain: { name: "USD Coin", version: "2", chainId: 1, verifyingContract: usdc },
          types: {
            TransferWithAuthorization: [
              { name: "from", type: "address" },
              { name: "to", type: "address" },
              { name: "value", type: "uint256" },
              { name: "validAfter", type: "uint256" },
              { name: "validBefore", type: "uint256" },
              { name: "nonce", type: "bytes32" }
            ]
          },
          primaryType: "TransferWithAuthorization",
          message: { from: address, to: spender, value: 100_000_000n, validAfter: 0n, validBefore, nonce: zeroHash }
        }
      }).pipe(Effect.provide(layer))
      yield* ethereum.send({
        account: ethereum.accounts[1]!,
        to: usdc,
        data: encodeFunctionData({
          abi: usdcAbi,
          functionName: "transferWithAuthorization",
          args: [address, spender, 100_000_000n, 0n, validBefore, zeroHash, signature]
        })
      })

      const paid = yield* ethereum.use((client) =>
        client.readContract({ address: usdc, abi: usdcAbi, functionName: "balanceOf", args: [spender] })
      )
      assert.strictEqual(paid, 100_000_000n)
      assert.isNotNull(yield* NftWallet.getLock({ nft }).pipe(Effect.provide(layer)))
    }))
})
