import { type AwakenedError, Event as PromiseEvent } from "@awakened-fun/sdk"
import { Awakened, Event, Identity, Metadata, NftWallet, Payments, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { Devnet } from "devnet/effect"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect, Queue, Stream } from "effect"

import { awakenedKitty, kitty, moreTokenIds, nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, nodeBehind, nodeUntil, spender, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const secondNft = { ...nft, tokenId: moreTokenIds[0] } as const
const collection = { chainId: 1, address: ape.address } as const

const nextBlock = Effect.gen(function*() {
  const ethereum = yield* Devnet.chain(Local, "ethereum")

  return (yield* ethereum.use((client) => client.getBlockNumber({ cacheTime: 0 }))) + 1n
})

const register = (token: typeof nft | typeof secondNft) =>
  Effect.map(Write.send(Identity.register({ nft: token, fileUrl: "" })), ({ value }) => value.agentId)
const setFile = (token: typeof nft | typeof secondNft, fileUrl: string) =>
  Write.send(Identity.setFileUrl({ nft: token, fileUrl }))

const summary = (events: ReadonlyArray<PromiseEvent.Event>) =>
  events.map((event) => [event.type, event.event, event.nft?.tokenId])

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

DevnetTest.layer(Local, { isolate: true })("Event", (it) => {
  it.effect("reads what happened to an NFT, in order, with the contracts' own names and arguments", () =>
    Effect.gen(function*() {
      const { account: { address: holder }, layer } = yield* withWallet({ atomic: true })
      yield* holdNft(holder)
      const fromBlock = yield* nextBlock
      const { agentId, hashes, wallet } = yield* Effect.gen(function*() {
        const agentId = yield* register(nft)
        const writes = [
          yield* setFile(nft, "https://example.com/momo.json"),
          yield* Write.send(Payments.set({ nft })),
          yield* Write.send(Payments.clear({ nft })),
          yield* Write.send(Metadata.set({ nft, entries: { mood: "awake" } }))
        ]

        return { agentId, hashes: writes.map(({ hash }) => hash), wallet: yield* NftWallet.getAddress({ nft }) }
      }).pipe(Effect.provide(layer))
      yield* holdNft(spender)
      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(layer))

      const events = yield* Effect.promise(() => PromiseEvent.get(awakened, { nft, fromBlock }))

      const [registered, ...rest] = events
      assert.deepStrictEqual(registered?.args, {
        agentId,
        standard: 0,
        boundAddress: nft.address,
        tokenId: 2222n,
        registeredBy: holder
      })
      assert.deepStrictEqual(rest.map(({ agentId, args, event, type }) => ({ type, event, agentId, args })), [
        {
          type: "file-changed",
          event: "AgentURISet",
          agentId,
          args: { agentId, newURI: "https://example.com/momo.json", updatedBy: holder }
        },
        {
          type: "payments-changed",
          event: "AgentWalletSet",
          agentId,
          args: { agentId, newWallet: wallet, updatedBy: holder }
        },
        { type: "payments-changed", event: "AgentWalletUnset", agentId, args: { agentId, updatedBy: holder } },
        {
          type: "metadata-changed",
          event: "MetadataSet",
          agentId,
          args: { agentId, metadataKey: "mood", metadataValue: "0x6177616b65", updatedBy: holder }
        },
        {
          type: "holder-changed",
          event: "Transfer",
          agentId: null,
          args: { from: holder, to: spender, tokenId: 2222n }
        }
      ])
      assert.deepStrictEqual(events.map((event) => event.nft), [nft, nft, nft, nft, nft, nft])
      assert.deepStrictEqual(rest.slice(0, 4).map((event) => event.transactionHash), hashes)
      assert.strictEqual(registered?.blockNumber, fromBlock)
    }))

  it.effect("reads the events of one NFT, of its collection or of the whole chain, and only the types asked for", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)
      yield* holdNft(account.address, secondNft)
      const fromBlock = yield* nextBlock

      const [ofNft, ofCollection, ofKitties, ofChain, files, none] = yield* Effect.gen(function*() {
        yield* register(nft)
        yield* register(secondNft)
        yield* setFile(secondNft, "https://example.com/second.json")
        yield* setFile(nft, "https://example.com/first.json")
        yield* holdNft(spender, secondNft)

        return yield* Effect.all([
          Event.get({ nft, fromBlock }),
          Event.get({ collection, fromBlock }),
          Event.get({ collection: { chainId: 1, address: kitty.address }, fromBlock }),
          Event.get({ chainId: 1, fromBlock }),
          Event.get({ collection, fromBlock, types: ["file-changed"] }),
          Event.get({ nft, fromBlock, types: [] })
        ])
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(summary(ofNft), [
        ["registered", "AgentBound", 2222n],
        ["file-changed", "AgentURISet", 2222n]
      ])
      assert.deepStrictEqual(summary(ofCollection), [
        ["registered", "AgentBound", 2222n],
        ["registered", "AgentBound", 2223n],
        ["file-changed", "AgentURISet", 2223n],
        ["file-changed", "AgentURISet", 2222n],
        ["holder-changed", "Transfer", 2223n]
      ])
      assert.deepStrictEqual(ofKitties, [])
      assert.deepStrictEqual(ofChain, ofCollection.slice(0, 4))
      assert.deepStrictEqual(files, ofCollection.slice(2, 4))
      assert.deepStrictEqual(none, [])
    }))

  it.effect("reads the transfers of a CryptoKitty, whose contract indexes nothing, and not those of another", () =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet()
      const fromBlock = yield* nextBlock
      yield* holdNft(spender, awakenedKitty)
      yield* holdNft(spender, kitty)

      const events = yield* Event.get({ nft: { chainId: 1, ...awakenedKitty }, fromBlock }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(summary(events), [["holder-changed", "Transfer", 92044n]])
      assert.strictEqual(events[0]?.event === "Transfer" ? events[0].args.to.toLowerCase() : null, spender)
    }))

  it.effect("splits a range the provider refuses without skipping a block, and stops at `maxRequests`", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer: signing, options } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)
      yield* register(nft).pipe(Effect.provide(signing))
      const fromBlock = yield* nextBlock
      const files = ["ipfs://1", "ipfs://2", "ipfs://3", "ipfs://4", "ipfs://5", "ipfs://6", "ipfs://7"]
      yield* Effect.forEach(files, (file) => setFile(nft, file)).pipe(Effect.provide(signing))
      const picky = Awakened.layer({
        ...options,
        transports: nodeBehind(ethereum, ({ method, params }) => {
          if (method === "eth_getLogs" && Number(params[0].toBlock) - Number(params[0].fromBlock) >= 2) {
            throw Object.assign(new Error("up to a 2 block range is allowed"), { code: -32600 })
          }
        })
      })

      const read = { chainId: 1, fromBlock, types: ["file-changed"] } as const
      const events = yield* Event.get(read).pipe(Effect.provide(picky))
      const refused = yield* code(Event.get({ ...read, maxRequests: 3 })).pipe(Effect.provide(picky))

      assert.deepStrictEqual(events.map((event) => event.event === "AgentURISet" ? event.args.newURI : null), files)
      assert.strictEqual(refused, "LOG_RANGE_TOO_LARGE")
    }))

  // A watch would never look at those blocks again.
  it.effect("fails when the RPC does not know the agent of an event yet, instead of losing the event", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, options } = yield* withWallet()
      yield* holdNft(account.address)
      const old = yield* ethereum.use((client) => client.getBlockNumber({ cacheTime: 0 }))
      yield* register(nft).pipe(Effect.provide(layer))
      const fromBlock = yield* nextBlock
      yield* setFile(nft, "https://example.com/momo.json").pipe(Effect.provide(layer))
      const lagging = Awakened.layer({ ...options, transports: nodeUntil(ethereum, old, () => true) })
      const read = Event.get({ collection, fromBlock, toBlock: fromBlock })

      const refused = yield* code(read).pipe(Effect.provide(lagging))

      assert.strictEqual(refused, "RPC_REQUEST_FAILED")
      assert.deepStrictEqual(summary(yield* read.pipe(Effect.provide(layer))), [["file-changed", "AgentURISet", 2222n]])
    }))

  it.effect("refuses a range that ends before it starts, no requests, and a collection that is no address", () =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet()

      const codes = yield* Effect.all([
        code(Event.get({ nft, fromBlock: 5n, toBlock: 4n })),
        code(Event.get({ nft, fromBlock: -1n, toBlock: 4n })),
        code(Event.get({ nft, fromBlock: 0n, maxRequests: 0 })),
        code(Event.get({ collection: { chainId: 1, address: "0x12" }, fromBlock: 0n })),
        code(Event.get({ chainId: 10, fromBlock: 0n })),
        code(Stream.runDrain(Event.watch({ nft, confirmations: -1 })))
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, [
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "UNKNOWN_CHAIN",
        "INVALID_ARGUMENT"
      ])
    }))

  it.effect("watches from now on, and gives an event once two blocks follow it", () =>
    Effect.gen(function*() {
      const polls = yield* Queue.unbounded<string>()
      const watched = yield* Queue.unbounded<PromiseEvent.Event>()
      const { account, ethereum, layer, options } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)
      yield* register(nft).pipe(Effect.provide(layer))
      yield* ethereum.use((client) => client.mine({ blocks: 2 }))
      const watching = Awakened.layer({
        ...options,
        transports: nodeBehind(ethereum, ({ method }) => {
          if (method === "eth_blockNumber") Queue.offerUnsafe(polls, method)
        })
      })
      // The second poll that starts after a change has seen it, and the first is done.
      const nextPolls = Effect.andThen(Queue.clear(polls), Effect.repeat(Queue.take(polls), { times: 2 }))

      yield* Event.watch({ nft, pollingInterval: "10 millis" }).pipe(
        Stream.runForEach((event) => Queue.offer(watched, event)),
        Effect.provide(watching),
        Effect.forkScoped
      )
      yield* nextPolls
      yield* setFile(nft, "https://example.com/momo.json").pipe(Effect.provide(layer))
      yield* ethereum.use((client) => client.mine({ blocks: 1 }))
      yield* nextPolls
      const early = yield* Queue.size(watched)
      yield* ethereum.use((client) => client.mine({ blocks: 1 }))
      const event = yield* Queue.take(watched)

      assert.strictEqual(early, 0)
      assert.deepStrictEqual(summary([event]), [["file-changed", "AgentURISet", 2222n]])
    }))

  it.effect("loses no event to a failed poll, follows an agent the NFT gets, and stops when told", () =>
    Effect.gen(function*() {
      const watched = yield* Queue.unbounded<ReadonlyArray<PromiseEvent.Event>>()
      const errors = yield* Queue.unbounded<PromiseEvent.watch.ErrorType>()
      const { account, ethereum, layer, options } = yield* withWallet({ atomic: true })
      const fromBlock = yield* nextBlock
      yield* holdNft(account.address)
      let failures = 1
      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(Awakened.layer({
        ...options,
        transports: nodeBehind(ethereum, ({ method }) => {
          if (method === "eth_getLogs" && failures-- > 0) throw new Error("connection refused")
        })
      })))
      const watch = (fromBlock: bigint, onEvents: PromiseEvent.watch.Options["onEvents"]) =>
        PromiseEvent.watch(awakened, {
          nft,
          fromBlock,
          confirmations: 0,
          pollingInterval: 10,
          onEvents,
          onError: (error) => Queue.offerUnsafe(errors, error)
        })

      const unwatch = watch(fromBlock, (events) => Queue.offerUnsafe(watched, events))
      const sale = yield* Queue.take(watched)
      yield* register(nft).pipe(Effect.provide(layer))
      const registered = yield* Queue.take(watched)
      yield* setFile(nft, "ipfs://1").pipe(Effect.provide(layer))
      const changed = yield* Queue.take(watched)
      unwatch()

      // Another watch sees two more changes, so the first had the time to.
      const seenByOther = yield* Queue.unbounded<ReadonlyArray<PromiseEvent.Event>>()
      const unwatchOther = watch(yield* nextBlock, (events) => Queue.offerUnsafe(seenByOther, events))
      yield* setFile(nft, "ipfs://2").pipe(Effect.provide(layer))
      yield* Queue.take(seenByOther)
      yield* setFile(nft, "ipfs://3").pipe(Effect.provide(layer))
      yield* Queue.take(seenByOther)
      unwatchOther()

      const failed = yield* Queue.takeAll(errors)
      assert.deepStrictEqual(failed.map((error) => [error.code, error.operation]), [[
        "RPC_REQUEST_FAILED",
        "Event.watch"
      ]])
      assert.deepStrictEqual(summary(sale), [["holder-changed", "Transfer", 2222n]])
      assert.deepStrictEqual(summary(registered), [["registered", "AgentBound", 2222n]])
      assert.deepStrictEqual(summary(changed), [["file-changed", "AgentURISet", 2222n]])
      assert.strictEqual(yield* Queue.size(watched), 0)
    }))
})
