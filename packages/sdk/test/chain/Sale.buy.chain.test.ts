import { type AwakenedError, Deployments } from "@awakened-fun/sdk"
import { Awakened, Identity, NftWallet, Payments, Write } from "@awakened-fun/sdk/effect"
import * as Sale from "@awakened-fun/sdk/effect/Sale"
import { assert } from "@effect/vitest"
import { Devnet } from "devnet/effect"
import type { DevnetWalletOptions } from "devnet/viem"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { createWalletClient, encodeFunctionData, erc20Abi, erc721Abi, http, parseEther } from "viem"

import { moreTokenIds, nft as ape, usdc } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import {
  giveUsdc,
  holdNft,
  other as seller,
  sent,
  spender,
  usdcOf,
  withWallet,
  withWalletDuring
} from "./clients.test-utils.ts"
import { makeOrders, nft } from "./sale.test-utils.ts"

const price = parseEther("6")
const [sellerFile, buyerFile] = ["https://seller.example/a.json", "https://buyer.example/a.json"]
const nothing = { allowances: [], nfts: [], operators: [], isComplete: true }

const failure = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), ({ reason }) => reason)
const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(failure(effect), (reason) => reason.code)

// The seller's agent is paid at the seller's address, and `spender` may take 5 units of USDC from the NFT's wallet.
const settings = [
  Identity.register({ nft, fileUrl: sellerFile }),
  Payments.set({ nft, to: seller.address }),
  NftWallet.send({
    nft,
    to: usdc,
    data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, 5n] })
  })
] as const

// `other` sells the ape, and the test's account buys it.
const withSale = Effect.fnUntraced(function*(walletOptions?: DevnetWalletOptions) {
  const setup = yield* withWallet(walletOptions)
  const { account, ethereum, options } = setup
  const sellerLayer = Awakened.layer({
    ...options,
    wallet: createWalletClient({ account: seller, chain: ethereum.chain, transport: http(ethereum.rpcUrl) })
  })
  yield* ethereum.setBalance({ address: seller.address, value: parseEther("1") })
  yield* ethereum.setBalance({ address: account.address, value: parseEther("10") })
  yield* holdNft(seller.address)
  yield* Write.send(settings).pipe(Effect.provide(sellerLayer))
  const book = makeOrders()
  const list = (terms: Partial<Parameters<typeof Sale.list<never>>[0]> = {}) =>
    Write.send(Sale.list({ nft, orders: book.orders, price, days: 7, ...terms })).pipe(
      Effect.provide(sellerLayer),
      Effect.map(({ value }) => value)
    )

  return { ...setup, ...book, sellerLayer, list }
})

const agent = Effect.gen(function*() {
  const ethereum = yield* Devnet.chain(Local, "ethereum")
  const identity = yield* Identity.get({ nft })

  return {
    holder: yield* ethereum.use((client) =>
      client.readContract({ address: ape.address, abi: erc721Abi, functionName: "ownerOf", args: [ape.tokenId] })
    ),
    fileUrl: identity?.fileUrl,
    paymentAddress: yield* Payments.get({ nft }),
    exposure: yield* NftWallet.getExposure({ nft })
  }
})

DevnetTest.layer(Local, { isolate: true })("Sale.buy", (it) => {
  it.effect("pays the seller and the market, and leaves nothing of the seller, in one batch", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, list, orders, wallet } = yield* withSale({ atomic: true })
      const balanceOf = (address: typeof spender) => ethereum.use((client) => client.getBalance({ address }))
      const listing = yield* list()
      const before = yield* Effect.all([balanceOf(seller.address), balanceOf(spender)])

      yield* Effect.gen(function*() {
        const { plan } = yield* Write.send(Sale.buy({ listing, orders, fileUrl: buyerFile }))

        assert.deepStrictEqual(plan.warnings, [])
        assert.deepStrictEqual(yield* agent, {
          holder: account.address,
          fileUrl: buyerFile,
          paymentAddress: null,
          exposure: nothing
        })
      }).pipe(Effect.provide(layer))
      const after = yield* Effect.all([balanceOf(seller.address), balanceOf(spender)])

      assert.deepStrictEqual([after[0] - before[0], after[1] - before[1]], [
        5_850_000_000_000_000_000n,
        150_000_000_000_000_000n
      ])
      assert.deepStrictEqual(sent(wallet.requests), ["wallet_sendCalls"])
    }))

  it.effect("pays in a token with one approval of the price, from a wallet without batches", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, list, orders, wallet } = yield* withSale()
      yield* giveUsdc(account.address, 1_000n)
      const listing = yield* list({ price: 1_000n, currency: usdc })

      yield* Effect.gen(function*() {
        const { plan } = yield* Write.send(Sale.buy({ listing, orders }))

        assert.deepStrictEqual(plan.requirements, [{ kind: "balance", amount: 1_000n, token: usdc }])
        assert.deepStrictEqual(yield* agent, {
          holder: account.address,
          fileUrl: sellerFile,
          paymentAddress: null,
          exposure: nothing
        })
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(yield* Effect.all([account.address, seller.address, spender].map(usdcOf)), [0n, 975n, 25n])
      const allowance = yield* ethereum.use((client) =>
        client.readContract({
          address: usdc,
          abi: erc20Abi,
          functionName: "allowance",
          args: [account.address, Deployments.ethereum.contracts.seaport]
        })
      )
      assert.strictEqual(allowance, 0n)
      // The approval, the purchase, the payment address, and the NFT's wallet.
      assert.strictEqual(sent(wallet.requests).length, 4)
    }))

  it.effect("keeps the seller's settings when asked to", () =>
    Effect.gen(function*() {
      const { account, layer, list, orders } = yield* withSale()
      const listing = yield* list()

      yield* Effect.gen(function*() {
        yield* Write.send(Sale.buy({ listing, orders, reset: false }))

        assert.deepStrictEqual(yield* agent, {
          holder: account.address,
          fileUrl: sellerFile,
          paymentAddress: seller.address,
          exposure: { ...nothing, allowances: [{ token: usdc, spender, amount: 5n }] }
        })
      }).pipe(Effect.provide(layer))
    }))

  it.effect("stops payments the seller turned on after the purchase was planned", () =>
    Effect.gen(function*() {
      const { layer, list, orders, sellerLayer } = yield* withSale({ atomic: true })
      const listing = yield* list()
      yield* Write.send(Payments.clear({ nft })).pipe(Effect.provide(sellerLayer))
      const plan = yield* Write.prepare(Sale.buy({ listing, orders })).pipe(Effect.provide(layer))
      yield* Write.send(Payments.set({ nft, to: seller.address })).pipe(Effect.provide(sellerLayer))

      yield* Write.send(plan).pipe(Effect.provide(layer))

      assert.isNull(yield* Payments.get({ nft }).pipe(Effect.provide(layer)))
    }))

  it.effect("leaves the allowances of a locked wallet, with a warning", () =>
    Effect.gen(function*() {
      const { layer, list, orders } = yield* withSale({ atomic: true })
      const listing = yield* list({ lock: true })

      yield* Effect.gen(function*() {
        const { plan } = yield* Write.send(Sale.buy({ listing, orders }))
        const { exposure, paymentAddress } = yield* agent

        assert.deepStrictEqual(plan.warnings.map(({ code }) => code), ["ALLOWANCES_STAY"])
        assert.deepStrictEqual([paymentAddress, exposure.allowances.length], [null, 1])
      }).pipe(Effect.provide(layer))
    }))

  it.effect("does not blame the listing when a call after the purchase fails", () =>
    Effect.gen(function*() {
      const { account, list, orders, sellerLayer } = yield* withSale()
      const listing = yield* list()
      // The seller locks the wallet once the buyer's wallet is open.
      const { layer } = yield* withWalletDuring(
        "eth_sendTransaction",
        Write.send(NftWallet.lock({ nft, days: 1 })).pipe(Effect.provide(sellerLayer))
      )

      yield* Effect.gen(function*() {
        const reason = yield* failure(Write.send(Sale.buy({ listing, orders })))

        assert.deepInclude(reason, { code: "CONTRACT_REVERTED", errorName: "AccountLocked" })
        assert.deepInclude(yield* agent, { holder: account.address, paymentAddress: null })
      }).pipe(Effect.provide(layer))
    }))

  it.effect("sends nothing for a listing that is over, that somebody changed, or that costs too much", () =>
    Effect.gen(function*() {
      const { layer, list, orders, sellerLayer, wallet } = yield* withSale()
      const expensive = yield* list({ price: parseEther("11") })
      const inUsdc = yield* list({ price: 7n, currency: usdc })
      const cancelled = yield* list()
      yield* Write.send(Sale.cancel({ listing: cancelled })).pipe(Effect.provide(sellerLayer))
      const buy = (listing: Sale.Listing) => failure(Write.send(Sale.buy({ listing, orders })))

      const [over, cheaper, otherApe, eth, token] = yield* Effect.all([
        // Before anything is simulated, so an app can say it early.
        failure(Write.prepare(Sale.buy({ listing: cancelled, orders }))),
        buy({ ...expensive, price: 1n }),
        buy({ ...expensive, nft: { ...nft, tokenId: moreTokenIds[0] } }),
        buy(expensive),
        buy(inUsdc)
      ]).pipe(Effect.provide(layer))

      assert.deepInclude(over, { code: "ORDER_NOT_ACTIVE", status: "cancelled" })
      assert.deepStrictEqual([cheaper.code, otherApe.code], ["ORDER_MISMATCH", "ORDER_MISMATCH"])
      assert.deepInclude(eth, { code: "INSUFFICIENT_ETH", required: parseEther("11"), available: parseEther("10") })
      assert.deepInclude(token, { code: "INSUFFICIENT_TOKEN_BALANCE", required: 7n, available: 0n })
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("says that somebody was faster, and that a market's signature is not the seller's", () =>
    Effect.gen(function*() {
      const { layer, list, orders, published, sellerLayer } = yield* withSale()
      const listing = yield* list()
      const signature = yield* Effect.promise(() => seller.signMessage({ message: "something else" }))
      const buy = (getSignature: typeof orders.getSignature) =>
        failure(Write.send(Sale.buy({ listing, orders: { ...orders, getSignature } }))).pipe(Effect.provide(layer))

      const forged = yield* buy(() => Effect.succeed({ signature }))
      const shapeless = yield* buy(() => Effect.succeed({ signature: "0x", extraData: "none" as "0x" }))
      const late = yield* buy(() =>
        Effect.as(
          Effect.orDie(Write.send(Sale.cancel({ listing })).pipe(Effect.provide(sellerLayer))),
          { signature: published[0]!.signature }
        )
      )

      assert.strictEqual(forged.code, "ORDER_MISMATCH")
      assert.deepInclude(shapeless, { code: "MARKET_FAILED", method: "getSignature" })
      assert.deepInclude(late, { code: "ORDER_NOT_ACTIVE", status: "cancelled" })
    }))

  it.effect("does not let an agent buy its own NFT, which nobody could move again", () =>
    Effect.gen(function*() {
      const { ethereum, list, orders, sellerLayer } = yield* withSale()
      const listing = yield* list()

      const refused = yield* Effect.gen(function*() {
        yield* ethereum.setBalance({ address: yield* NftWallet.getAddress({ nft }), value: parseEther("10") })

        return yield* code(Write.send(Sale.buy({ listing, orders }), { via: NftWallet.via({ nft }) }))
      }).pipe(Effect.provide(sellerLayer))

      assert.strictEqual(refused, "OWNERSHIP_CYCLE")
    }))

  it.effect("pays with what a write before it brings, and sells on to the next buyer", () =>
    Effect.gen(function*() {
      const { account, layer, list, orders, sellerLayer } = yield* withSale({ atomic: true })
      yield* giveUsdc(seller.address, 1_000n)
      const listing = yield* list({ price: 1_000n, currency: usdc })
      const pull = Write.fromCalls({
        calls: [{
          to: usdc,
          data: encodeFunctionData({
            abi: erc20Abi,
            functionName: "transferFrom",
            args: [seller.address, account.address, 1_000n]
          })
        }]
      })
      yield* Write.send(Write.fromCalls({
        calls: [{
          to: usdc,
          data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [account.address, 1_000n] })
        }]
      })).pipe(Effect.provide(sellerLayer))

      yield* Write.send([pull, Sale.buy({ listing, orders })]).pipe(Effect.provide(layer))
      const { value: next } = yield* Write.send(Sale.list({ nft, orders, price: 1n, days: 1 })).pipe(
        Effect.provide(layer)
      )
      yield* Write.send(Sale.buy({ listing: next, orders })).pipe(Effect.provide(sellerLayer))

      assert.deepInclude(yield* agent.pipe(Effect.provide(layer)), { holder: seller.address, paymentAddress: null })
    }))
})
