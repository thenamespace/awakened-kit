import { type AwakenedError, NftWallet as PromiseNftWallet } from "@awakened-fun/sdk"
import { Awakened, Delegate, NftWallet, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { type Address, encodeFunctionData, erc20Abi, zeroAddress } from "viem"

import { agentAbi, kitty, moreTokenIds, nft as ape, wrappedName } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, mistyped, other, sent, spender, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const [second, third] = moreTokenIds
const ape2 = { address: ape.address, tokenId: second } as const
const ape3 = { address: ape.address, tokenId: third } as const

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

// The NFT, held by the test's account, and the address of its wallet, which has 1 ETH.
const withNft = Effect.fnUntraced(function*(...parameters: Parameters<typeof withWallet>) {
  const setup = yield* withWallet(...parameters)
  const { account, ethereum, layer } = setup
  yield* holdNft(account.address)
  const address = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(layer))
  yield* ethereum.setBalance({ address, value: 10n ** 18n })
  const ownerOf = ({ address, tokenId }: typeof ape2 | typeof ape3 | typeof kitty) =>
    ethereum.use((client) => client.readContract({ address, abi: agentAbi, functionName: "ownerOf", args: [tokenId] }))
  const balanceOf = (address: Address) => ethereum.use((client) => client.getBalance({ address }))

  return { ...setup, address, ownerOf, balanceOf }
})

DevnetTest.layer(Local, { isolate: true })("NftWallet.send", (it) => {
  it.effect("sends the wallet's own money, and several calls as one transaction without a wallet that batches", () =>
    Effect.gen(function*() {
      const { address, balanceOf, layer, wallet } = yield* withNft()
      yield* Write.send(NftWallet.create({ nft })).pipe(Effect.provide(layer))

      yield* Write.send(NftWallet.send({ nft, to: spender, value: 3n })).pipe(Effect.provide(layer))
      yield* Write.send(NftWallet.send({ nft, calls: [{ to: spender, value: 4n }, { to: other.address, value: 5n }] }))
        .pipe(Effect.provide(layer))

      assert.strictEqual(sent(wallet.requests).length, 3)
      assert.strictEqual(yield* balanceOf(address), 10n ** 18n - 12n)
      assert.strictEqual(yield* balanceOf(spender), 7n)
      assert.strictEqual(yield* balanceOf(other.address), 5n)
    }))

  it.effect("creates the wallet first when nobody did, in the same approval", () =>
    Effect.gen(function*() {
      const { balanceOf, layer, wallet } = yield* withNft({ atomic: true })

      yield* Write.send(NftWallet.send({ nft, to: spender, value: 3n })).pipe(Effect.provide(layer))

      assert.deepStrictEqual(sent(wallet.requests), ["wallet_sendCalls"])
      assert.strictEqual(yield* balanceOf(spender), 3n)
    }))

  it.effect("sends tokens and NFTs of each standard, and reads what is left", () =>
    Effect.gen(function*() {
      const { address, ethereum, layer, ownerOf, token } = yield* withNft({ atomic: true })
      yield* ethereum.tokens.fund(address, { USDC: 10_000_000n })
      yield* holdNft(address, ape2)
      yield* holdNft(address, kitty)
      yield* holdNft(address, wrappedName)

      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(layer))
      yield* Write.send([
        NftWallet.create({ nft }),
        NftWallet.transferToken({ nft, token, to: spender, amount: 4_000_000n }),
        NftWallet.transferNft({ nft, item: ape2, to: spender }),
        NftWallet.transferNft({ nft, item: kitty, to: spender }),
        NftWallet.transferNft({ nft, item: wrappedName, to: spender })
      ]).pipe(Effect.provide(layer))
      const balances = yield* Effect.promise(() => PromiseNftWallet.getBalances(awakened, { nft, tokens: [token] }))

      assert.deepStrictEqual(balances, { address, native: 10n ** 18n, tokens: [{ token, amount: 6_000_000n }] })
      assert.strictEqual((yield* ownerOf(ape2)).toLowerCase(), spender)
      assert.strictEqual((yield* ownerOf(kitty)).toLowerCase(), spender)
      const names = yield* ethereum.use((client) =>
        client.readContract({
          address: wrappedName.address,
          abi: agentAbi,
          functionName: "balanceOf",
          args: [spender, wrappedName.tokenId]
        })
      )
      assert.strictEqual(names, 1n)
    }))

  it.effect("obeys the holder of the NFT whose wallet holds this one, and nobody else, delegates too", () =>
    Effect.gen(function*() {
      const { address, balanceOf, layer, options } = yield* withNft({ atomic: true })
      const inner = { ...nft, tokenId: second }
      const stranger = Awakened.layer({ ...options, account: other })
      yield* Write.send(Delegate.allow({ nft, address: other.address })).pipe(Effect.provide(layer))

      const refused = [
        yield* code(Write.send(NftWallet.send({ nft, to: spender, value: 1n }))).pipe(Effect.provide(stranger))
      ]
      yield* Write.send(NftWallet.create({ nft })).pipe(Effect.provide(layer))
      refused.push(
        yield* code(Write.send(NftWallet.send({ nft, to: spender, value: 1n }))).pipe(Effect.provide(stranger))
      )
      // The ape's wallet holds another ape. That one's wallet is not there yet, and then it is.
      yield* holdNft(address, ape2)
      const send = Write.send(NftWallet.send({ nft: inner, to: spender, data: "0x" })).pipe(Effect.provide(layer))
      yield* send
      yield* send

      assert.deepStrictEqual(refused, ["NOT_HOLDER", "NOT_HOLDER"])
      assert.strictEqual(yield* balanceOf(spender), 0n)
      assert.isTrue(yield* NftWallet.isCreated({ nft: inner }).pipe(Effect.provide(layer)))
    }))

  it.effect("refuses to send an NFT into a wallet that belongs to it", () =>
    Effect.gen(function*() {
      const { address, layer, ownerOf, wallet } = yield* withNft({ atomic: true })
      yield* holdNft(address, ape2)

      const [own, deep] = yield* Effect.gen(function*() {
        const own = yield* NftWallet.getAddress({ nft: { ...nft, tokenId: second } })
        const deep = yield* NftWallet.getAddress({ nft: { ...nft, tokenId: third } })
        yield* Write.send([
          NftWallet.create({ nft }),
          NftWallet.create({ nft: { ...nft, tokenId: third } })
        ])

        return [own, deep]
      }).pipe(Effect.provide(layer))
      // Ape 3 is in the wallet of ape 2, which is in the wallet of the first.
      yield* holdNft(own, ape3)
      const before = sent(wallet.requests).length
      const data = encodeFunctionData({
        abi: agentAbi,
        functionName: "transferFrom",
        args: [address, own, second]
      })

      const codes = yield* Effect.all([
        // Its own wallet, before it exists.
        code(Write.send(NftWallet.transferNft({ nft, item: ape2, to: own }))),
        code(Write.send(NftWallet.send({ nft, calls: [{ to: spender, value: 1n }, { to: ape.address, data }] }))),
        code(Write.send(NftWallet.transferNft({ nft, item: ape2, to: deep })))
      ]).pipe(Effect.provide(layer))
      yield* Write.send(NftWallet.create({ nft: { ...nft, tokenId: second } })).pipe(Effect.provide(layer))
      const existing = yield* code(Write.send(NftWallet.transferNft({ nft, item: ape2, to: own }))).pipe(
        Effect.provide(layer)
      )

      assert.deepStrictEqual([...codes, existing], Array.from({ length: 4 }, () => "OWNERSHIP_CYCLE"))
      assert.strictEqual(sent(wallet.requests).length, before + 1)
      assert.strictEqual(yield* ownerOf(ape2), address)
    }))

  it.effect("says which money the wallet lacks, before it asks the holder", () =>
    Effect.gen(function*() {
      const { ethereum, layer, address, token, wallet } = yield* withNft()
      yield* Write.send(NftWallet.create({ nft })).pipe(Effect.provide(layer))
      yield* ethereum.tokens.fund(address, { USDC: 1n })

      const errors = yield* Effect.all([
        Effect.flip(Write.send(NftWallet.send({ nft, to: spender, value: 2n * 10n ** 18n }))),
        Effect.flip(Write.send(NftWallet.transferToken({ nft, token, to: spender, amount: 2n })))
      ]).pipe(Effect.provide(layer))

      const [eth, usdc] = errors.map((error) => error.reason)
      assert.deepInclude(eth, { code: "INSUFFICIENT_ETH", required: 2n * 10n ** 18n, available: 10n ** 18n })
      assert.deepInclude(usdc, { code: "INSUFFICIENT_TOKEN_BALANCE", token, required: 2n, available: 1n })
      assert.strictEqual(sent(wallet.requests).length, 1)
    }))

  it.effect("refuses nothing to send, nobody to send to, and amounts that make no sense", () =>
    Effect.gen(function*() {
      const { layer, token } = yield* withNft()
      const data = encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, 1n] })

      const codes = yield* Effect.all([
        code(Write.send(NftWallet.send({ nft, calls: [] }))),
        code(Write.send(NftWallet.send({ nft, to: zeroAddress, value: 1n }))),
        code(Write.send(NftWallet.send({ nft, calls: [{ to: mistyped, data }] }))),
        code(Write.send(NftWallet.transferToken({ nft, token, to: zeroAddress, amount: 1n }))),
        code(Write.send(NftWallet.transferToken({ nft, token, to: spender, amount: 0n }))),
        code(Write.send(NftWallet.transferToken({ nft, token: mistyped, to: spender, amount: 1n }))),
        code(Write.send(NftWallet.transferNft({ nft, item: ape2, to: zeroAddress }))),
        code(Write.send(NftWallet.transferNft({ nft, item: ape2, to: spender, amount: 2n }))),
        code(Write.send(NftWallet.send({ nft: { chainId: 1, ...wrappedName }, to: spender, value: 1n })))
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, [
        ...Array.from({ length: 8 }, () => "INVALID_ARGUMENT"),
        "NO_SINGLE_OWNER"
      ])
    }))
})
