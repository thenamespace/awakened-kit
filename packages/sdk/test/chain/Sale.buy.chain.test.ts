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
  mistyped,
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
const inside = { ...ape, tokenId: moreTokenIds[0] } as const
const contents: Sale.Contents = { native: parseEther("2"), tokens: [{ token: usdc, amount: 500n }], nfts: [inside] }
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

// The NFT's wallet holds 500 units of USDC, 2 ETH and another ape.
const withContents = Effect.fnUntraced(function*(options?: DevnetWalletOptions) {
  const setup = yield* withSale(options)
  const { ethereum, sellerLayer } = setup
  const address = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(sellerLayer))
  yield* ethereum.setBalance({ address, value: parseEther("2") })
  yield* giveUsdc(address, 500n)
  yield* holdNft(address, inside)
  const take = {
    ape: Effect.orDie(Write.send(NftWallet.transferNft({ nft, item: inside, to: seller.address }))),
    ether: Effect.orDie(Write.send(NftWallet.send({ nft, to: seller.address, value: 1n }))),
    usdc: Effect.orDie(Write.send(NftWallet.transferToken({ nft, token: usdc, amount: 1n, to: seller.address })))
  }

  return { ...setup, address, take }
})

DevnetTest.layer(Local, { isolate: true })("Sale.buy with expect", (it) => {
  it.effect("buys when the wallet holds what a report showed, and leaves it there", () =>
    Effect.gen(function*() {
      const { account, address, layer, list, orders, wallet } = yield* withContents({ atomic: true })
      const listing = yield* list()

      yield* Effect.gen(function*() {
        const { comesWith } = yield* Sale.getReport({ nft, tokens: [usdc], nfts: [inside] })
        yield* Write.send(Sale.buy({ listing, orders, expect: comesWith, fileUrl: buyerFile }))
        const after = yield* Effect.all({ agent, usdc: usdcOf(address) })

        assert.deepStrictEqual(comesWith, contents)
        assert.deepStrictEqual(after, {
          agent: { holder: account.address, fileUrl: buyerFile, paymentAddress: null, exposure: nothing },
          usdc: 500n
        })
        assert.deepStrictEqual(sent(wallet.requests), ["wallet_sendCalls"])
      }).pipe(Effect.provide(layer))
    }))

  it.effect("undoes the purchase when the seller takes something out after the buyer's last look", () =>
    Effect.gen(function*() {
      const { account, address, ethereum, list, orders, sellerLayer, take } = yield* withContents()
      const listing = yield* list()
      const { layer } = yield* withWalletDuring(
        "wallet_sendCalls",
        take.usdc.pipe(Effect.provide(sellerLayer)),
        { atomic: true }
      )

      yield* Effect.gen(function*() {
        const gone = yield* failure(Write.send(Sale.buy({ listing, orders, expect: contents })))
        const { holder } = yield* agent
        const money = yield* ethereum.use((client) => client.getBalance({ address: account.address }))
        // Without `expect` the same purchase goes through.
        yield* Write.send(Sale.buy({ listing, orders }))

        assert.deepInclude(gone, { code: "CONTENT_GONE", token: usdc, expected: 500n, available: 499n })
        assert.strictEqual(holder, seller.address)
        assert.isAbove(Number(money), Number(parseEther("9.9")))
        assert.deepStrictEqual([(yield* agent).holder, yield* usdcOf(address)], [account.address, 499n])
      }).pipe(Effect.provide(layer))
    }))

  it.effect("says what is gone, for money and NFTs, before and after it was planned", () =>
    Effect.gen(function*() {
      const { layer, list, orders, sellerLayer, take, wallet } = yield* withContents({ atomic: true })
      const listing = yield* list()
      const buyAfter = (theft: Effect.Effect<unknown, never, Awakened.Awakened>, expect: Sale.Contents) =>
        failure(Write.send(Sale.buy({
          listing,
          orders: {
            ...orders,
            getSignature: (request) =>
              Effect.andThen(theft.pipe(Effect.provide(sellerLayer)), orders.getSignature(request))
          },
          expect
        })))

      const [ether, apeGone, planned] = yield* Effect.all([
        buyAfter(take.ether, { native: contents.native }),
        buyAfter(take.ape, { nfts: contents.nfts }),
        failure(Write.prepare(Sale.buy({ listing, orders, expect: contents })))
      ]).pipe(Effect.provide(layer))

      const twoEther = {
        code: "CONTENT_GONE",
        token: null,
        expected: 2_000_000_000_000_000_000n,
        available: 1_999_999_999_999_999_999n
      } as const
      assert.deepInclude(ether, twoEther)
      assert.deepInclude(apeGone, { code: "CONTENT_GONE", token: ape.address, tokenId: inside.tokenId })
      assert.deepInclude(planned, twoEther)
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("does not trust a token that never fails to prove itself", () =>
    Effect.gen(function*() {
      const { ethereum, layer, list, orders } = yield* withContents({ atomic: true })
      const listing = yield* list()
      const token = "0x00000000000000000000000000000000000000e1"
      // It answers 500 to everything, so `transfer` never reverts. Compound's cTokens do so too when there is too little.
      yield* ethereum.use((client) => client.setCode({ address: token, bytecode: "0x6101f45f5260205ff3" }))

      const refused = yield* failure(
        Write.prepare(Sale.buy({ listing, orders, expect: { tokens: [{ token, amount: 500n }] } }))
      ).pipe(Effect.provide(layer))

      assert.deepInclude(refused, { code: "INVALID_ARGUMENT", argument: "expect.tokens", input: token })
    }))

  it.effect("needs a wallet with batches, and an NFT's wallet that is not locked", () =>
    Effect.gen(function*() {
      const { layer, list, orders, sellerLayer, wallet } = yield* withContents()
      const listing = yield* list()
      const buy = (expect: Sale.Contents) => code(Write.send(Sale.buy({ listing, orders, expect })))

      const refused = yield* Effect.all([
        buy(contents),
        buy({ native: -1n }),
        buy({ tokens: [{ token: mistyped, amount: 1n }] }),
        buy({ nfts: [{ address: mistyped, tokenId: 1n }] }),
        Effect.andThen(
          Effect.orDie(Write.send(NftWallet.lock({ nft, days: 1 })).pipe(Effect.provide(sellerLayer))),
          buy(contents)
        )
      ]).pipe(Effect.provide(layer))
      const before = sent(wallet.requests)
      // Nothing to expect needs no batch.
      yield* Write.send(Sale.buy({ listing, orders, expect: { native: 0n, tokens: [{ token: usdc, amount: 0n }] } }))
        .pipe(
          Effect.provide(layer)
        )

      assert.deepStrictEqual(refused, [
        "WALLET_BATCH_UNSUPPORTED",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "NFT_WALLET_LOCKED"
      ])
      assert.deepStrictEqual(before, [])
    }))

  it.effect("lets an agent buy with its own wallet, whatever wallet its holder has", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, list, orders, wallet } = yield* withContents()
      const listing = yield* list()
      const agentNft = { chainId: 1, address: ape.address, tokenId: moreTokenIds[1] } as const
      yield* holdNft(account.address, agentNft)

      yield* Effect.gen(function*() {
        yield* Write.send(NftWallet.create({ nft: agentNft }))
        const address = yield* NftWallet.getAddress({ nft: agentNft })
        yield* ethereum.setBalance({ address, value: price })
        const before = sent(wallet.requests).length
        yield* Write.send(Sale.buy({ listing, orders, expect: contents }), { via: NftWallet.via({ nft: agentNft }) })

        assert.deepInclude(yield* agent, { holder: address, paymentAddress: null })
        assert.strictEqual(sent(wallet.requests).length - before, 1)
      }).pipe(Effect.provide(layer))
    }))

  it.effect("creates the NFT's wallet when somebody only sent money to its address", () =>
    Effect.gen(function*() {
      const { ethereum, layer, list, orders } = yield* withSale({ atomic: true })
      const other = { chainId: 1, ...inside }
      yield* holdNft(seller.address, inside)
      const listing = yield* list({ nft: other })

      yield* Effect.gen(function*() {
        yield* ethereum.setBalance({ address: yield* NftWallet.getAddress({ nft: other }), value: 7n })
        yield* Write.send(Sale.buy({ listing, orders, expect: { native: 7n } }))

        assert.isTrue(yield* NftWallet.isCreated({ nft: other }))
      }).pipe(Effect.provide(layer))
    }))
})
