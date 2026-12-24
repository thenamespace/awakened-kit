import { type AwakenedError, Deployments, Indexer, type Reviews as PromiseReviews } from "@awakened-fun/sdk"
import { Awakened, Identity, NftWallet, Payments, Reviews, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { custom, encodeFunctionData, type Hex, http, multicall3Abi, parseAbi, stringToHex, zeroHash } from "viem"

import { moreTokenIds, newestAgentId, nft as ape, wrappedName } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, nodeBehind, other, sent, spender, withPeople, withWallet } from "./clients.test-utils.ts"

const { adapter } = Deployments.ethereum.contracts
const nft = { chainId: 1, ...ape } as const
const reference = "0x81857ade3fe8c82429a4a1a4aab4c904939d3d625760a96be453c726e888c21f"

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

// An attestation as anybody can write it, without the SDK's rules.
const attestData = (ubid: Hex, type: number, data: Hex) =>
  encodeFunctionData({
    abi: parseAbi(["function attest(uint8 attestationType, bytes32 ubid, bytes32 variant, bytes data)"]),
    functionName: "attest",
    args: [type, ubid, zeroHash, data]
  })
const attest = (ubid: Hex, ...attestations: ReadonlyArray<readonly [type: number, data: Hex]>) =>
  Write.fromCalls({
    calls: attestations.map(([type, data]) => ({ to: adapter, data: attestData(ubid, type, data) }))
  })

const register = Identity.register({ nft, fileUrl: "https://example.com/momo.json" })

DevnetTest.layer(Local, { isolate: true })("Reviews", (it) => {
  it.effect("counts the newest star and rating of each author, and the one before when that is revoked", () =>
    Effect.gen(function*() {
      const { layer, otherLayer } = yield* withPeople
      const count = Effect.map(
        Reviews.getSummary({ nft }),
        ({ isComplete, ratings, stars }) => ({ isComplete, ratings, stars })
      )

      yield* Write.send(Reviews.rate({ nft, rating: 10 })).pipe(Effect.provide(otherLayer))
      const [rated, revoked] = yield* Effect.gen(function*() {
        yield* Write.send(Reviews.star({ nft }))
        yield* Write.send(Reviews.rate({ nft, rating: 40 }))
        const { value: { id } } = yield* Write.send(Reviews.rate({ nft, rating: 90 }))
        const rated = yield* count
        yield* Write.send([Reviews.unstar({ nft }), Reviews.revoke({ nft, id: id! })])

        return [rated, yield* count]
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(rated, { stars: 1, ratings: { count: 2, average: 50 }, isComplete: true })
      assert.deepStrictEqual(revoked, { stars: 0, ratings: { count: 2, average: 25 }, isComplete: true })
    }))

  it.effect("lists what each author wrote, the newest first, and only what was asked for", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, options, otherLayer } = yield* withPeople
      // Older nodes do not say when an event was.
      const node = http(ethereum.rpcUrl)({ chain: ethereum.chain })
      const oldNode = Awakened.layer({
        ...options,
        transports: {
          1: custom({
            request: async (request) => {
              const answer = await node.request(request)

              return Array.isArray(answer) && request.method === "eth_getLogs"
                ? answer.map((log: object) => ({ ...log, blockTimestamp: undefined }))
                : answer
            }
          })
        }
      })
      const text = "Plays good chess ♟"

      const comment = yield* Write.send(Reviews.comment({ nft, text })).pipe(Effect.provide(otherLayer))
      const [rating, job, all, comments, own] = yield* Effect.gen(function*() {
        const rating = yield* Write.send(Reviews.rate({ nft, rating: 0, text }))
        const job = yield* Write.send(Reviews.rateTransaction({ nft, reference, rating: 100 }))

        return [
          rating,
          job,
          yield* Reviews.list({ nft }),
          yield* Reviews.list({ nft, type: "comment" }),
          yield* Reviews.list({ nft, author: account.address })
        ] as const
      }).pipe(Effect.provide(layer))

      const dated = yield* Reviews.list({ nft }).pipe(Effect.provide(oldNode))
      const { timestamp } = yield* ethereum.use((client) =>
        client.getBlock({ blockNumber: job.receipts[0]!.blockNumber })
      )
      const base = { nft, author: account.address, relation: null }
      assert.isTrue(all.isComplete)
      assert.deepStrictEqual(all.items[0]?.date, new Date(Number(timestamp) * 1000))
      assert.deepStrictEqual(dated, all)
      assert.deepStrictEqual(all.items.map((review) => ({ ...review, date: null })), [
        {
          ...base,
          type: "transaction",
          id: job.value.id!,
          reference,
          rating: 100,
          text: null,
          date: null,
          transactionHash: job.hash
        },
        {
          ...base,
          type: "rating",
          id: rating.value.id!,
          rating: 0,
          text,
          date: null,
          transactionHash: rating.hash
        },
        {
          ...base,
          type: "comment",
          id: comment.value.id!,
          author: other.address,
          text,
          date: null,
          transactionHash: comment.hash
        }
      ])
      assert.deepStrictEqual(comments.items.map(({ type }) => type), ["comment"])
      assert.deepStrictEqual(own.items.map(({ type }) => type), ["transaction", "rating"])
    }))

  it.effect("gives each review of one batch its own ID", () =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withWallet({ atomic: true })
      const second = { ...nft, tokenId: moreTokenIds[0] }

      const [{ value }, first, others] = yield* Effect.all([
        Write.send([
          Reviews.rate({ nft: second, rating: 1 }),
          Reviews.star({ nft }),
          Reviews.rate({ nft, rating: 1 }),
          Reviews.comment({ nft, text: "One" }),
          Reviews.comment({ nft, text: "Two" })
        ]),
        Reviews.list({ nft }),
        Reviews.list({ nft: second })
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(sent(wallet.requests), ["wallet_sendCalls"])
      assert.deepStrictEqual(
        value.map(({ id }) => id),
        [...others.items, ...[...first.items].reverse()].map(({ id }) => id)
      )
    }))

  it.effect("lets only the author take a review back", () =>
    Effect.gen(function*() {
      const { layer, otherLayer, wallet } = yield* withPeople
      const { value: { id } } = yield* Write.send(Reviews.comment({ nft, text: "Good" })).pipe(
        Effect.provide(otherLayer)
      )
      const review = { nft, id: id!, author: other.address }
      const count = Effect.map(Reviews.list({ nft }), ({ items }) => items.length)

      const [refused, sends, afterStranger] = yield* Effect.gen(function*() {
        const refused = yield* code(Write.send(Reviews.revoke(review)))
        const sends = sent(wallet.requests).length
        // Without the author, nobody can tell before it lands.
        yield* Write.send(Reviews.revoke({ nft, id: id! }))

        return [refused, sends, yield* count]
      }).pipe(Effect.provide(layer))
      yield* Write.send(Reviews.revoke(review)).pipe(Effect.provide(otherLayer))

      assert.deepStrictEqual([refused, sends, afterStranger], ["INVALID_ARGUMENT", 0, 1])
      assert.strictEqual(yield* count.pipe(Effect.provide(layer)), 0)
    }))

  it.effect.each([
    { title: "an ape", token: ape },
    { title: "a token that many can hold", token: wrappedName }
  ])(
    "refuses the holder's ratings of $title before anything is sent, and takes a comment",
    ({ token }) =>
      Effect.gen(function*() {
        const { account, layer, wallet } = yield* withPeople
        const nft = { chainId: 1, ...token }
        yield* holdNft(account.address, token)

        const { codes, reviews, sends } = yield* Effect.gen(function*() {
          const codes = [
            yield* code(Write.send(Reviews.star({ nft }))),
            yield* code(Write.send(Reviews.rate({ nft, rating: 100 }))),
            yield* code(Write.send(Reviews.rateTransaction({ nft, reference, rating: 100 })))
          ]
          const sends = sent(wallet.requests).length
          yield* Write.send([Reviews.unstar({ nft }), Reviews.comment({ nft, text: "Thanks!" })])

          return { codes, sends, reviews: (yield* Reviews.list({ nft })).items }
        }).pipe(Effect.provide(layer))

        assert.deepStrictEqual(codes, ["OWN_AGENT", "OWN_AGENT", "OWN_AGENT"])
        assert.strictEqual(sends, 0)
        assert.deepStrictEqual(reviews.map(({ relation, type }) => [type, relation]), [["comment", "holder"]])
      })
  )

  it.effect("leaves out the ratings of whoever belongs to the agent, and says how many", () =>
    Effect.gen(function*() {
      const { account, layer, otherLayer, thirdLayer } = yield* withPeople
      yield* holdNft(account.address)
      const via = NftWallet.via({ nft })
      const summary = (options?: Partial<PromiseReviews.getSummary.Parameters>) =>
        Effect.map(Reviews.getSummary({ nft, ...options }), ({ leftOut, ratings }) => ({ ...ratings, ...leftOut }))
      const none = { holder: 0, pastHolder: 0, wallet: 0, paymentAddress: 0 }

      const refused = yield* Effect.gen(function*() {
        const { value: [{ ubid }] } = yield* Write.send([
          register,
          Payments.set({ nft, to: other.address, signer: other })
        ])
        // The contract takes what the SDK refuses.
        yield* Write.send(attest(ubid, [3, "0x64"]))
        yield* Write.send(attest(ubid, [3, "0x64"]), { via })

        return yield* code(Write.send(Reviews.rate({ nft, rating: 100 }), { via }))
      }).pipe(Effect.provide(layer))
      yield* Write.send(Reviews.rate({ nft, rating: 100 })).pipe(Effect.provide(otherLayer))
      yield* Write.send(Reviews.rate({ nft, rating: 20 })).pipe(Effect.provide(thirdLayer))
      const held = yield* summary().pipe(Effect.provide(layer))
      const everybody = yield* summary({ include: "all" }).pipe(Effect.provide(layer))
      yield* holdNft(spender)
      const sold = yield* summary().pipe(Effect.provide(layer))
      yield* Write.send(Reviews.rate({ nft, rating: 60 })).pipe(Effect.provide(layer))
      const ratedAfter = yield* summary().pipe(Effect.provide(layer))

      assert.strictEqual(refused, "OWN_AGENT")
      assert.deepStrictEqual(held, { count: 1, average: 20, ...none, holder: 1, wallet: 1, paymentAddress: 1 })
      assert.deepStrictEqual(everybody, { count: 4, average: 80, ...none })
      assert.deepStrictEqual(sold, { count: 1, average: 20, ...none, pastHolder: 1, wallet: 1, paymentAddress: 1 })
      assert.deepStrictEqual(ratedAfter, { count: 2, average: 40, ...none, wallet: 1, paymentAddress: 1 })
    }))

  // Whoever holds one of such a token could give it to every critic.
  it.effect("counts the rating of somebody who was given a token that many can hold afterwards", () =>
    Effect.gen(function*() {
      const { account, layer, otherLayer } = yield* withPeople
      const nft = { chainId: 1, ...wrappedName }
      yield* holdNft(account.address, wrappedName)
      yield* Write.send(Reviews.rate({ nft, rating: 10 })).pipe(Effect.provide(otherLayer))
      yield* holdNft(other.address, wrappedName)

      const { leftOut, ratings } = yield* Reviews.getSummary({ nft }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(ratings, { count: 1, average: 10 })
      assert.strictEqual(leftOut.holder, 0)
    }))

  it.effect("reads more reviews from the chain than an RPC takes in one request", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, options } = yield* withPeople
      yield* holdNft(account.address)
      const { value: { ubid } } = yield* Write.send(register).pipe(Effect.provide(layer))
      const comments = Array.from({ length: 600 }, (_, index) => ({
        target: adapter,
        allowFailure: false,
        callData: attestData(ubid, 4, stringToHex(`${index}`))
      }))
      yield* ethereum.send({
        account,
        to: "0xcA11bde05977b3631167028862bE2a173976CA11",
        data: encodeFunctionData({ abi: multicall3Abi, functionName: "aggregate3", args: [comments] })
      })
      const strict = Awakened.layer({
        ...options,
        transports: nodeBehind(ethereum, ({ method, params }) => {
          if (method === "eth_getLogs" && params[0].topics.flat().length > 503) throw new Error("exceed max topics")
        })
      })

      const { isComplete, items } = yield* Reviews.list({ nft }).pipe(Effect.provide(strict))

      assert.deepStrictEqual([items.length, isComplete], [600, true])
    }))

  it.effect("says it does not know everything when the RPC has no old blocks", () =>
    Effect.gen(function*() {
      const { ethereum, layer, options, otherLayer } = yield* withPeople
      yield* Write.send(Reviews.rate({ nft, rating: 80 })).pipe(Effect.provide(otherLayer))
      yield* ethereum.mine()
      const newest = yield* ethereum.use((client) => client.getBlockNumber())
      const pruned = Awakened.layer({
        ...options,
        transports: nodeBehind(ethereum, ({ method, params }) => {
          const isOld = method === "eth_call" && String(params[1]).startsWith("0x") && BigInt(params[1]) < newest
          if (isOld) throw new Error("missing trie node")
        })
      })

      const known = yield* Reviews.getSummary({ nft }).pipe(Effect.provide(layer))
      const unknown = yield* Reviews.getSummary({ nft }).pipe(Effect.provide(pruned))

      assert.deepStrictEqual([known.isComplete, unknown.isComplete], [true, false])
      assert.deepStrictEqual(unknown.ratings, { count: 1, average: 80 })
    }))

  it.effect("ignores attestations that make no sense, and keeps the author's valid one before them", () =>
    Effect.gen(function*() {
      const { account, layer, otherLayer } = yield* withPeople
      yield* holdNft(account.address)
      const { value: { ubid } } = yield* Write.send(register).pipe(Effect.provide(layer))

      const { items: reviews } = yield* Effect.gen(function*() {
        yield* Write.send([Reviews.star({ nft }), Reviews.rate({ nft, rating: 70 })])
        yield* Write.send(attest(
          ubid,
          [2, "0x02"],
          [2, "0x0000"],
          [3, "0x65"],
          [3, "0x"],
          [4, "0x"],
          [5, "0x50"],
          [1, "0x01"]
        ))

        return yield* Reviews.list({ nft })
      }).pipe(Effect.provide(otherLayer))

      assert.deepStrictEqual(
        reviews.map((review) => review.type === "rating" ? [review.type, review.rating] : [review.type]),
        [["rating", 70], ["star"]]
      )
    }))

  it.effect("refuses a rating, a text and a hash that cannot be stored", () =>
    Effect.gen(function*() {
      const { layer } = yield* withPeople
      const codes = yield* Effect.forEach([
        Reviews.rate({ nft, rating: 101 }),
        Reviews.rate({ nft, rating: -1 }),
        Reviews.rate({ nft, rating: 1.5 }),
        Reviews.comment({ nft, text: " " }),
        Reviews.rateTransaction({ nft, rating: 1, reference: "0x01" }),
        Reviews.revoke({ nft, id: "0x01" })
      ], (write) => code(Write.send(write))).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, Array.from({ length: 6 }, () => "INVALID_ARGUMENT"))
    }))

  it.effect("reviews as an agent when the wallet of its NFT sends", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withPeople
      const own = { ...ape, tokenId: moreTokenIds[0] }
      yield* holdNft(account.address, own)
      const via = NftWallet.via({ nft: { chainId: 1, ...own } })

      const [address, { value }, { items: reviews }] = yield* Effect.all([
        NftWallet.getAddress({ nft: { chainId: 1, ...own } }),
        Write.send(Reviews.star({ nft }), { via }),
        Reviews.list({ nft })
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(reviews.map(({ author, id }) => [author, id]), [[address, value.id]])
    }))

  it.effect("reads every page of an indexer, once, and the chain for one that has no reviews", () =>
    Effect.gen(function*() {
      const { layer, options } = yield* withPeople
      const review = (index: number, isRevoked = false): Indexer.IndexedReview => ({
        id: `0x${`${index}`.padStart(64, "0")}`,
        author: spender,
        type: 4,
        data: "0x486921",
        blockNumber: BigInt(index),
        logIndex: 0,
        transactionHash: reference,
        date: new Date(index),
        isRevoked
      })
      const indexer = Indexer.make({
        id: "pages",
        getAgents: () => Effect.succeed({ agentIds: [], newestAgentId }),
        getReviews: ({ cursor }) =>
          Effect.succeed(
            cursor === undefined
              ? { items: [review(3), review(2)], cursor: "next" }
              : { items: [review(2), review(1, true), review(0)], cursor: null }
          )
      })
      const texts = Effect.map(
        Reviews.list({ nft }),
        ({ items }) => items.map((review) => review.type === "comment" ? [review.date.getTime(), review.text] : [])
      )
      yield* Write.send(Reviews.comment({ nft, text: "From the chain" })).pipe(Effect.provide(layer))

      const paged = yield* texts.pipe(Effect.provide(Awakened.layer({ ...options, indexer })))
      const fromChain = yield* texts.pipe(Effect.provide(layer))

      assert.deepStrictEqual(paged, [[3, "Hi!"], [2, "Hi!"], [0, "Hi!"]])
      assert.deepStrictEqual(fromChain.map(([, text]) => text), ["From the chain"])
    }))
})
