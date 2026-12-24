import { type AwakenedError, Deployments, Plan } from "@awakened-fun/sdk"
import { Awakened, NftWallet, Write } from "@awakened-fun/sdk/effect"
import * as Sale from "@awakened-fun/sdk/effect/Sale"
import * as PromiseSale from "@awakened-fun/sdk/Sale"
import * as SaleError from "@awakened-fun/sdk/SaleError"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Data, Effect } from "effect"
import { type Address, encodeFunctionData, erc721Abi, type Hex, padHex, parseAbi, parseEther, zeroHash } from "viem"

import { kitty, moreTokenIds, nft as ape, openSeaConduit, usdc } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, mistyped, other, sent, spender, withPeople } from "./clients.test-utils.ts"
import { makeOrders, nft } from "./sale.test-utils.ts"

const price = parseEther("6")
const nobody = "0x0000000000000000000000000000000000000000"

class ApiDown extends Data.TaggedError("ApiDown") {}

const failure = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), ({ reason }) => reason)
const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(failure(effect), (reason) => reason.code)

const withApe = Effect.gen(function*() {
  const setup = yield* withPeople
  const { account, ethereum } = setup
  yield* holdNft(account.address)
  const operates = (operator: Address) =>
    ethereum.use((client) =>
      client.readContract({
        address: ape.address,
        abi: erc721Abi,
        functionName: "isApprovedForAll",
        args: [account.address, operator]
      })
    )

  return { ...setup, ...makeOrders(), operates, options: { nft, price, days: 7 } }
})

DevnetTest.layer(Local, { isolate: true })("Sale.list", (it) => {
  it.effect("publishes what the holder signed, and a buyer reads the same listing", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, operates, options, orders, published, wallet } = yield* withApe

      yield* Effect.gen(function*() {
        const before = yield* Sale.getListing({ nft, orders })
        const { value: listing } = yield* Write.send(Sale.list({ ...options, orders }))
        const found = yield* Sale.getListing({ nft, orders })
        const { timestamp } = yield* ethereum.use((client) => client.getBlock())

        const { expires, hash: _, order, ...rest } = listing
        assert.deepStrictEqual([before, found, published.length], [null, listing, 1])
        assert.deepStrictEqual(rest, {
          nft,
          seller: account.address,
          price: 6_000_000_000_000_000_000n,
          currency: null,
          fees: [{ recipient: spender, amount: 150_000_000_000_000_000n }]
        })
        assert.strictEqual(order.consideration[0]?.startAmount, 5_850_000_000_000_000_000n)
        assert.approximately(expires.getTime(), (Number(timestamp) + 7 * 86_400) * 1000, 60_000)
        assert.isTrue(yield* operates(openSeaConduit.address))
        assert.strictEqual(sent(wallet.requests).length, 1)
      }).pipe(Effect.provide(layer))
    }))

  it.effect("publishes a plan that was shown first, and nothing for a copy of it", () =>
    Effect.gen(function*() {
      const { layer, options, orders, published, wallet } = yield* withApe

      yield* Effect.gen(function*() {
        const plan = yield* Write.prepare(Sale.list({ ...options, orders }))
        const copied = yield* code(Write.send(Plan.fromJson(Plan.toJson(plan))))
        const before = [...published, ...sent(wallet.requests)]
        const { value: listing } = yield* Write.send(plan)

        assert.deepStrictEqual(plan.requirements.map(({ kind }) => kind), ["signature"])
        // The market takes 2.5%, and the holder sees what is left before they sign.
        const [requirement] = plan.requirements
        assert.include(requirement?.kind === "signature" ? requirement.description : "", "for 6 ETH until")
        assert.include(requirement?.kind === "signature" ? requirement.description : "", "You get 5.85 ETH")
        assert.deepStrictEqual([copied, before], ["PLAN_UNSIGNED", []])
        assert.deepStrictEqual(yield* Sale.getListing({ nft, orders }), listing)
      }).pipe(Effect.provide(layer))
    }))

  it.effect("needs a signature alone once the market is approved, and warns about a cheaper listing", () =>
    Effect.gen(function*() {
      const { layer, options, orders, published } = yield* withApe

      yield* Effect.gen(function*() {
        yield* Write.send(Sale.list({ ...options, orders, price: 5n, currency: usdc }))
        const otherMoney = yield* Write.send(Sale.list({ ...options, orders }))
        const cheaper = yield* Write.send(Sale.list({ ...options, orders, price: 9n, currency: usdc }))

        const cheapest = yield* Write.send(Sale.list({ ...options, orders, price: 4n, currency: usdc }))

        assert.deepStrictEqual([otherMoney.hash, otherMoney.hashes, published.length], ["0x", [], 4])
        assert.deepStrictEqual(cheapest.plan.warnings, [])
        assert.deepStrictEqual(
          [otherMoney, cheaper].map(({ plan }) => plan.warnings.map(({ code }) => code)),
          [["OTHER_LISTING_ACTIVE"], ["CHEAPER_LISTING_ACTIVE"]]
        )
      }).pipe(Effect.provide(layer))
    }))

  it.effect("uses a market's own conduit only when the seller names it, and warns about high fees", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, operates, options, orders } = yield* withApe
      // A key starts with the address of whoever makes the conduit.
      const conduitKey = padHex(account.address, { dir: "right", size: 32 })
      const conduits = parseAbi([
        "function createConduit(bytes32 key, address owner) returns (address)",
        "function getConduit(bytes32 key) view returns (address conduit, bool exists)"
      ])
      const { controller } = openSeaConduit
      yield* ethereum.send({
        account,
        to: controller,
        data: encodeFunctionData({ abi: conduits, functionName: "createConduit", args: [conduitKey, account.address] })
      })
      const [conduit] = yield* ethereum.use((client) =>
        client.readContract({ address: controller, abi: conduits, functionName: "getConduit", args: [conduitKey] })
      )
      const market = (basisPoints: number) => ({
        ...orders,
        getTerms: () => Effect.succeed({ fees: [{ recipient: spender, basisPoints }], conduitKey })
      })

      yield* Effect.gen(function*() {
        const refused = yield* code(Write.send(Sale.list({ ...options, orders: market(1_500) })))
        const isApprovedBefore = yield* operates(conduit)
        const { plan } = yield* Write.send(Sale.list({ ...options, orders: market(1_500), conduits: [conduitKey] }))
        const expensive = yield* Write.prepare(
          Sale.list({ ...options, price: price / 2n, orders: market(1_501), conduits: [conduitKey] })
        )

        assert.deepStrictEqual([refused, isApprovedBefore], ["ORDER_MISMATCH", false])
        assert.deepStrictEqual([yield* operates(conduit), plan.warnings], [true, []])
        assert.deepStrictEqual(expensive.warnings.map(({ code }) => code), ["HIGH_FEES"])
      }).pipe(Effect.provide(layer))
    }))

  it.effect("locks the NFT's wallet for as long as the listing", () =>
    Effect.gen(function*() {
      const { layer, options, orders } = yield* withApe

      yield* Effect.gen(function*() {
        const { value: { expires } } = yield* Write.send(Sale.list({ ...options, orders, lock: true }))

        assert.deepStrictEqual(yield* NftWallet.getLock({ nft }), expires)
      }).pipe(Effect.provide(layer))
    }))

  it.effect("approves a single NFT in a collection older than ERC-721", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, options, orders } = yield* withApe
      yield* holdNft(account.address, kitty)
      const cat = { chainId: 1, ...kitty }

      const { value } = yield* Write.send(Sale.list({ ...options, nft: cat, orders })).pipe(Effect.provide(layer))
      const found = yield* Sale.getListing({ nft: cat, orders }).pipe(Effect.provide(layer))
      // The market's conduit takes the cat, as it does when somebody buys it.
      yield* ethereum.setBalance({ address: openSeaConduit.address, value: price })
      yield* ethereum.use((client) => client.impersonateAccount({ address: openSeaConduit.address }))
      yield* ethereum.send({
        account: openSeaConduit.address,
        to: kitty.address,
        data: encodeFunctionData({
          abi: erc721Abi,
          functionName: "transferFrom",
          args: [account.address, other.address, kitty.tokenId]
        })
      })
      const moved = yield* Sale.getListing({ nft: cat, orders }).pipe(Effect.provide(layer))

      assert.deepStrictEqual([found, moved], [value, null])
    }))

  it.effect("keeps the approval when the market refuses, and passes on what a market of effects fails with", () =>
    Effect.gen(function*() {
      const { layer, operates, options, orders } = yield* withApe
      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(layer))
      const cause = new Error("no more listings today")
      const refusing: PromiseSale.Orders = {
        getTerms: () => Promise.resolve({ fees: [], conduitKey: openSeaConduit.key }),
        find: () => Promise.resolve(null),
        publish: () => Promise.reject(cause),
        getSignature: () => Promise.reject(cause)
      }

      const refused = yield* failure(Write.send(PromiseSale.list({ ...options, orders: refusing }))).pipe(
        Effect.provideService(Awakened.Awakened, awakened)
      )
      const known = new SaleError.SaleError({ reason: new SaleError.MarketFailed({ method: "find", status: 429 }) })
      const kept = yield* Effect.flip(
        Write.send(PromiseSale.list({ ...options, orders: { ...refusing, find: () => Promise.reject(known) } }))
      ).pipe(Effect.provide(layer))
      const down = yield* Effect.flip(
        Write.send(Sale.list({ ...options, orders: { ...orders, publish: () => Effect.fail(new ApiDown()) } }))
      ).pipe(Effect.provide(layer))

      assert.deepInclude(refused, { code: "MARKET_FAILED", method: "publish", cause })
      assert.isTrue(yield* operates(openSeaConduit.address))
      assert.strictEqual(kept, known)
      assert.strictEqual(down._tag, "ApiDown")
    }))

  it.effect("lists for the holder's own account alone, not for a wallet it uses", () =>
    Effect.gen(function*() {
      const { account, layer, options, orders } = yield* withApe
      const outer = { chainId: 1, address: ape.address, tokenId: moreTokenIds[0] } as const
      yield* holdNft(account.address, outer)

      const codes = yield* Effect.gen(function*() {
        const list = code(Write.send(Sale.list({ ...options, orders }), { via: NftWallet.via({ nft: outer }) }))
        yield* Write.send(NftWallet.create({ nft: outer }))
        const fromWallet = yield* list
        yield* holdNft(yield* NftWallet.getAddress({ nft: outer }))
        const insideWallet = yield* list

        return [fromWallet, insideWallet]
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, ["NOT_HOLDER", "NOT_HOLDER"])
    }))

  it.effect("signs nothing that is no sale, or not the holder's to sell", () =>
    Effect.gen(function*() {
      const { layer, options, orders, otherLayer, published, wallet } = yield* withApe
      const list = (changes: Partial<Parameters<typeof Sale.list<never>>[0]>) =>
        code(Write.send(Sale.list({ ...options, orders, ...changes })))
      const terms = (changes: Partial<PromiseSale.Terms>, conduits: ReadonlyArray<Hex> = []) =>
        list({
          conduits,
          orders: {
            ...orders,
            getTerms: () => Effect.succeed({ fees: [], conduitKey: zeroHash, ...changes })
          }
        })

      const invalid = yield* Effect.all([
        list({ price: 0n }),
        list({ price: 2n ** 256n }),
        list({ days: 0 }),
        list({ days: 366 }),
        list({ days: Number.NaN }),
        list({ currency: mistyped })
      ]).pipe(Effect.provide(layer))
      const market = yield* Effect.all([
        terms({ fees: [{ recipient: spender, basisPoints: 10_000 }] }),
        terms({ fees: [{ recipient: spender, basisPoints: -1 }] }),
        terms({ fees: [{ recipient: spender, basisPoints: 0.5 }] }),
        terms({ fees: [{ recipient: nobody, basisPoints: 1 }] }),
        terms({ zone: mistyped }),
        terms({ conduitKey: "0x01" })
      ]).pipe(Effect.provide(layer))
      const conduitKey = `0x${"11".repeat(32)}` as const
      const unknown = yield* terms({ conduitKey }, [conduitKey]).pipe(Effect.provide(layer))
      const stranger = yield* list({}).pipe(Effect.provide(otherLayer))

      assert.deepStrictEqual(invalid, [
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT"
      ])
      assert.deepStrictEqual(market, [
        "MARKET_FAILED",
        "MARKET_FAILED",
        "MARKET_FAILED",
        "MARKET_FAILED",
        "MARKET_FAILED",
        "MARKET_FAILED"
      ])
      assert.deepStrictEqual([unknown, stranger], ["ORDER_MISMATCH", "NOT_HOLDER"])
      assert.deepStrictEqual([published, wallet.requests.filter((method) => method.startsWith("eth_sign"))], [[], []])
    }))
})

DevnetTest.layer(Local, { isolate: true })("Sale.cancel", (it) => {
  it.effect("ends a listing for good, for its seller alone", () =>
    Effect.gen(function*() {
      const { account, layer, options, orders, otherLayer } = yield* withApe

      yield* Effect.gen(function*() {
        const { value: listing } = yield* Write.send(Sale.list({ ...options, orders }))
        const stranger = yield* failure(Write.send(Sale.cancel({ listing }))).pipe(Effect.provide(otherLayer))
        const changed = yield* code(Write.send(Sale.cancel({ listing: { ...listing, price: 1n } })))
        yield* Write.send(Sale.cancel({ listing }))
        const found = yield* Sale.getListing({ nft, orders })
        const again = yield* failure(Write.send(Sale.cancel({ listing })))
        const { plan } = yield* Write.send(Sale.list({ ...options, orders, price: price + 1n }))

        assert.deepInclude(stranger, { code: "NOT_SELLER", seller: account.address, sender: other.address })
        assert.strictEqual(changed, "ORDER_MISMATCH")
        assert.isNull(found)
        // Nobody can buy the cheaper one any more.
        assert.deepStrictEqual(plan.warnings, [])
        assert.deepInclude(again, { code: "ORDER_NOT_ACTIVE", status: "cancelled", hash: listing.hash })
      }).pipe(Effect.provide(layer))
    }))

  it.effect("ends a listing whose NFT the seller gave away, which is good again when it comes back", () =>
    Effect.gen(function*() {
      const { account, layer, options, orders } = yield* withApe

      yield* Effect.gen(function*() {
        const { value: listing } = yield* Write.send(Sale.list({ ...options, orders }))
        yield* holdNft(other.address)
        const away = yield* Sale.getListing({ nft, orders })
        yield* holdNft(account.address)
        const back = yield* Sale.getListing({ nft, orders })
        yield* holdNft(other.address)
        yield* Write.send(Sale.cancel({ listing }))
        yield* holdNft(account.address)

        assert.deepStrictEqual([away, back, yield* Sale.getListing({ nft, orders })], [null, listing, null])
      }).pipe(Effect.provide(layer))
    }))
})

DevnetTest.layer(Local, { isolate: true })("Sale.getListing", (it) => {
  it.effect("gives nothing before the time, after it, and once the seller took everything or the approval back", () =>
    Effect.gen(function*() {
      const { ethereum, layer, options, orders } = yield* withApe
      const approve = (isApproved: boolean) =>
        Write.send(Write.fromCalls({
          calls: [{
            to: ape.address,
            data: encodeFunctionData({
              abi: erc721Abi,
              functionName: "setApprovalForAll",
              args: [openSeaConduit.address, isApproved]
            })
          }]
        }))

      yield* Effect.gen(function*() {
        const { value: listing } = yield* Write.send(Sale.list({ ...options, orders }))
        yield* approve(false)
        const unapproved = yield* Sale.getListing({ nft, orders })
        yield* approve(true)
        const approved = yield* Sale.getListing({ nft, orders })
        const early = yield* Sale.getListing({
          nft,
          orders: {
            ...orders,
            find: () => Effect.succeed({ ...listing.order, startTime: listing.order.endTime - 1n })
          }
        })
        yield* ethereum.clock.advance("7 days")
        const late = yield* Sale.getListing({ nft, orders })
        const { value: next } = yield* Write.send(Sale.list({ ...options, orders, price: 1n }))
        const active = yield* Sale.getListing({ nft, orders })
        yield* Write.send(Write.fromCalls({
          calls: [{
            to: Deployments.ethereum.contracts.seaport,
            data: encodeFunctionData({
              abi: parseAbi(["function incrementCounter()"]),
              functionName: "incrementCounter"
            })
          }]
        }))
        const allCancelled = yield* Sale.getListing({ nft, orders })

        assert.deepStrictEqual([unapproved, approved, early, late], [null, listing, null, null])
        assert.deepStrictEqual([active, allCancelled], [next, null])
      }).pipe(Effect.provide(layer))
    }))
})
