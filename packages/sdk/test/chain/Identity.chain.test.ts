import {
  type AwakenedError,
  Deployments,
  Identity as PromiseIdentity,
  Indexer,
  Write as PromiseWrite
} from "@awakened-fun/sdk"
import { Awakened, Identity, NftWallet, Reviews, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Array, Effect } from "effect"
import { type Address, encodeFunctionData, http } from "viem"

import {
  agentAbi,
  awakenedKitty,
  kitty,
  moreTokenIds,
  newestAgentId,
  nft as ape,
  punk,
  twiceRegisteredName,
  wrappedName
} from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import {
  holdNft,
  local,
  nodeUntil,
  registerElsewhere,
  type RpcRequest,
  sent,
  withWallet,
  withWalletDuring
} from "./clients.test-utils.ts"

const { adapter } = Deployments.ethereum.contracts
const multicall3 = "0xca11bde05977b3631167028862be2a173976ca11"
const fileUrl = "https://example.com/momo.json"
const nft = { chainId: 1, ...ape } as const

const indexing = (
  agentIds: ReadonlyArray<bigint>,
  newest: bigint | null = newestAgentId,
  newestAgentBlock?: bigint
) =>
  Indexer.make({
    id: "test",
    getAgents: () => Effect.succeed({ agentIds, newestAgentId: newest, newestAgentBlock })
  })

// What a registration of `token` by `account` with another program does.
const registerOutside = Effect.fnUntraced(function*(token: { readonly address: Address; readonly tokenId: bigint }) {
  const { account, ethereum } = yield* local
  yield* ethereum.send({
    account,
    to: adapter,
    data: encodeFunctionData({
      abi: agentAbi,
      functionName: "register",
      args: [0, token.address, token.tokenId, "https://example.com/outside.json"]
    })
  })
})

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

DevnetTest.layer(Local, { isolate: true })("Identity.register", (it) => {
  it.effect.each([
    { title: "an ape", token: ape },
    { title: "a CryptoKitty, which is older than ERC-165", token: kitty },
    { title: "a wrapped ENS name, which is ERC-1155 and answers ownerOf", token: wrappedName }
  ])("gives $title an agent that reads back", ({ token }) =>
    Effect.gen(function*() {
      const { account, ethereum, layer } = yield* withWallet()
      yield* holdNft(account.address, token)
      const nft = { chainId: 1, ...token }

      const { value } = yield* Write.send(Identity.register({ nft, fileUrl })).pipe(Effect.provide(layer))

      const [binding, ubid] = yield* ethereum.use((client) =>
        Promise.all([
          client.readContract({ address: adapter, abi: agentAbi, functionName: "bindingOf", args: [value.agentId] }),
          client.readContract({ address: adapter, abi: agentAbi, functionName: "bindingHashOf", args: [value.agentId] })
        ])
      )
      assert.strictEqual(binding.tokenId, token.tokenId)
      assert.strictEqual(value.ubid, ubid)
      assert.deepStrictEqual(yield* Identity.get({ nft }).pipe(Effect.provide(layer)), {
        agentId: value.agentId,
        ubid,
        fileUrl,
        otherAgentIds: []
      })
    }))

  it.effect("uploads the file once, and points the agent at the URL it answered", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet()
      yield* holdNft(account.address)
      const uploads: Array<unknown> = []
      const upload = (file: unknown) => Effect.sync(() => (uploads.push(file), fileUrl))
      const registering = () => Identity.register({ nft, file: { name: "Momo" }, upload })

      const { identity, refused } = yield* Effect.gen(function*() {
        const register = registering()
        yield* Write.prepare(register)
        yield* Write.send(register)

        return {
          identity: yield* Identity.get({ nft }),
          refused: yield* code(Write.prepare(registering()))
        }
      }).pipe(Effect.provide(layer))

      assert.strictEqual(identity?.fileUrl, fileUrl)
      assert.strictEqual(refused, "ALREADY_REGISTERED")
      assert.deepStrictEqual(uploads, [{ name: "Momo" }])
    }))

  it.effect.each([
    { title: "rejects", upload: () => Promise.reject(new Error("the server is full")) },
    { title: "answers with no URL", upload: () => Promise.resolve("") }
  ])("sends nothing when the upload $title", ({ upload }) =>
    Effect.gen(function*() {
      const { account, layer, wallet } = yield* withWallet()
      yield* holdNft(account.address)
      const register = PromiseIdentity.register({ nft, file: { name: "Momo" }, upload })

      const refused = yield* code(Write.send(register)).pipe(Effect.provide(layer))

      assert.strictEqual(refused, "FILE_UPLOAD_FAILED")
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  // A second agent could never be removed, so each of these must stop before the wallet opens.
  it.effect("refuses an NFT the indexer knows an agent of", () =>
    Effect.gen(function*() {
      const { account, layer, wallet } = yield* withWallet()
      yield* holdNft(account.address, awakenedKitty)

      const error = yield* Effect.flip(
        Write.send(Identity.register({ nft: { chainId: 1, ...awakenedKitty }, fileUrl }))
      ).pipe(Effect.provide(layer))

      assert.deepInclude(error.reason, { _tag: "AlreadyRegistered", agentId: 57013n })
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("refuses an NFT with an agent the indexer has not read yet", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet()
      yield* holdNft(account.address)
      yield* registerElsewhere
      const register = Write.send(Identity.register({ nft, fileUrl })).pipe(Effect.provide(layer))
      const { value } = yield* register
      yield* registerElsewhere

      const error = yield* Effect.flip(register)

      assert.deepInclude(error.reason, { _tag: "AlreadyRegistered", agentId: value.agentId })
    }))

  // Anybody can register agents without an NFT, thousands at a time.
  it.effect("finds an agent the indexer has not read yet among thousands", () =>
    Effect.gen(function*() {
      const { ethereum, options } = yield* local
      const block = yield* ethereum.use((client) => client.getBlockNumber())
      const { account, layer } = yield* withWallet()
      yield* holdNft(account.address)
      const { value } = yield* Write.send(Identity.register({ nft, fileUrl })).pipe(Effect.provide(layer))
      const behind = Awakened.layer({ ...options, indexer: indexing([], 40_000n, block) })

      const identity = yield* Identity.get({ nft }).pipe(Effect.provide(behind))

      assert.strictEqual(identity?.agentId, value.agentId)
    }))

  // Some servers of a public RPC are behind the others, and say of a new agent that there is none.
  it.effect.each([
    { title: "all of it", isBehind: () => true, indexed: (agentId: bigint) => indexing([agentId], agentId) },
    {
      title: "one server of it",
      isBehind: ({ method, params }: RpcRequest) => method === "eth_call" && params[0].to?.toLowerCase() === multicall3,
      indexed: () => indexing([])
    }
  ])(
    "does not register an NFT with an agent when the RPC is behind: $title",
    ({ indexed, isBehind }) =>
      Effect.gen(function*() {
        const { account, ethereum, layer, options, wallet } = yield* withWallet()
        yield* holdNft(account.address)
        const old = yield* ethereum.use((client) => client.getBlockNumber())
        const { value } = yield* Write.send(Identity.register({ nft, fileUrl })).pipe(Effect.provide(layer))
        const again = Awakened.layer({
          ...options,
          wallet: wallet.client,
          indexer: indexed(value.agentId),
          transports: nodeUntil(ethereum, old, isBehind)
        })

        const result = yield* code(Write.send(Identity.register({ nft, fileUrl }))).pipe(Effect.provide(again))

        assert.strictEqual(result, "RPC_REQUEST_FAILED")
        assert.deepStrictEqual(sent(wallet.requests), ["eth_sendTransaction"])
      })
  )

  it.effect("registers an NFT once when two sends start together", () =>
    Effect.gen(function*() {
      const { account, layer, wallet } = yield* withWallet()
      yield* holdNft(account.address)
      const register = Effect.result(Write.send(Identity.register({ nft, fileUrl })))

      const results = yield* Effect.all([register, register], { concurrency: "unbounded" }).pipe(Effect.provide(layer))

      const failures = Array.getFailures(results)
      assert.deepStrictEqual(failures.map(({ code }) => code), ["PLAN_IN_PROGRESS"])
      assert.deepStrictEqual(sent(wallet.requests), ["eth_sendTransaction"])
    }))

  it.effect("stops a prepared plan once the NFT was registered elsewhere, before the wallet opens", () =>
    Effect.gen(function*() {
      const { account, layer, wallet } = yield* withWallet()
      yield* holdNft(account.address)
      const plan = yield* Write.prepare(Identity.register({ nft, fileUrl })).pipe(Effect.provide(layer))
      yield* registerOutside(ape)

      const error = yield* Effect.flip(Write.send(plan)).pipe(Effect.provide(layer))

      assert.deepInclude(error.reason, { _tag: "AlreadyRegistered", agentId: newestAgentId + 1n })
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect.each([
    { title: "no indexer", indexer: null },
    { title: "one that does not serve the chain", indexer: Indexer.make({ id: "elsewhere" }) }
  ])("refuses an NFT with an agent when the client has $title", ({ indexer }) =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet({}, { indexer })
      yield* holdNft(account.address)
      const register = Write.send(Identity.register({ nft, fileUrl })).pipe(Effect.provide(layer))
      yield* register

      assert.strictEqual(yield* code(register), "ALREADY_REGISTERED")
    }))

  it.effect("says so when the RPC serves another chain", () =>
    Effect.gen(function*() {
      const { base, options } = yield* local
      const layer = Awakened.layer({ ...options, transports: { 1: http(base.rpcUrl) } })

      const errors = yield* Effect.all([
        Effect.flip(Identity.get({ nft })),
        Effect.flip(NftWallet.getAddress({ nft }))
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(errors.map(({ code }) => code), ["INVALID_OPTION", "INVALID_OPTION"])
      assert.deepInclude(errors[0].reason, { option: "transports[1]", value: base.chainId })
    }))

  it.effect("refuses to register the same NFT twice in one send", () =>
    Effect.gen(function*() {
      const { account, layer, wallet } = yield* withWallet()
      yield* holdNft(account.address)
      const register = Identity.register({ nft, fileUrl })

      const refused = yield* code(Write.send([register, register]).pipe(Effect.provide(layer)))

      assert.strictEqual(refused, "ALREADY_REGISTERED")
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect.each([
    {
      title: "fails",
      expected: "INDEXER_UNAVAILABLE",
      indexer: Indexer.fromPromise({ id: "test", getAgents: () => Promise.reject(new Error("offline")) })
    },
    { title: "is too far behind to check the rest", expected: "INDEXER_BEHIND", indexer: indexing([], 40_000n) }
  ])("does not register when the indexer $title", ({ expected, indexer }) =>
    Effect.gen(function*() {
      const { account, layer, wallet } = yield* withWallet({}, { indexer })
      yield* holdNft(account.address)

      const register = yield* code(Write.send(Identity.register({ nft, fileUrl })).pipe(Effect.provide(layer)))
      const read = yield* code(Identity.get({ nft }).pipe(Effect.provide(layer)))

      assert.deepStrictEqual([register, read], [expected, expected])
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("refuses somebody who does not hold the NFT, before the wallet opens", () =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withWallet()

      const nfts = [ape, wrappedName].map((token) => ({ chainId: 1, ...token }))
      const codes = yield* Effect.forEach(nfts, (nft) => code(Write.send(Identity.register({ nft, fileUrl })))).pipe(
        Effect.provide(layer)
      )

      assert.deepStrictEqual(codes, ["NOT_HOLDER", "NOT_HOLDER"])
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("refuses a CryptoPunk, a wallet's address and a token nobody minted", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet()
      const refused = (token: { readonly address: `0x${string}`; readonly tokenId: bigint }) =>
        code(Write.send(Identity.register({ nft: { chainId: 1, ...token }, fileUrl })))

      const codes = yield* Effect.all([
        refused(punk),
        refused({ address: account.address, tokenId: 1n }),
        refused({ address: ape.address, tokenId: 99_999n })
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, ["TOKEN_NOT_SUPPORTED", "TOKEN_NOT_SUPPORTED", "TOKEN_NOT_FOUND"])
    }))

  it.effect("stops a prepared plan once the NFT was sold, before the wallet opens", () =>
    Effect.gen(function*() {
      const { account, layer, wallet } = yield* withWallet()
      yield* holdNft(account.address)
      const plan = yield* Write.prepare(Identity.register({ nft, fileUrl })).pipe(Effect.provide(layer))
      yield* holdNft("0x00000000000000000000000000000000000000aa")

      assert.strictEqual(yield* code(Write.send(plan).pipe(Effect.provide(layer))), "NOT_HOLDER")
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("registers several NFTs in one batch, and says which agent is whose", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, wallet } = yield* withWallet({ atomic: true })
      const nfts = [ape.tokenId, ...moreTokenIds].map((tokenId) => ({ ...nft, tokenId }))
      yield* Effect.forEach(nfts, (nft) => holdNft(account.address, nft))

      const last = { ...nft, tokenId: 2226n }
      const lastFileUrl = "https://example.com/last.json"

      const { value: registered } = yield* Write.send([
        ...nfts.map((nft) => Identity.register({ nft, fileUrl })),
        Identity.setFileUrl({ nft: last, fileUrl: lastFileUrl })
      ]).pipe(Effect.provide(layer))

      const value = registered.slice(0, nfts.length) as ReadonlyArray<PromiseIdentity.Registered>

      const bindings = yield* ethereum.use((client) =>
        Promise.all(value.map(({ agentId }) =>
          client.readContract({ address: adapter, abi: agentAbi, functionName: "bindingOf", args: [agentId] })
        ))
      )
      assert.deepStrictEqual(sent(wallet.requests), ["wallet_sendCalls"])
      assert.deepStrictEqual(
        bindings.map((binding) =>
          binding.tokenId
        ),
        nfts.map((nft) => nft.tokenId)
      )
      assert.strictEqual((yield* Identity.get({ nft: last }).pipe(Effect.provide(layer)))?.fileUrl, lastFileUrl)
    }))

  it.effect("returns the agent it got when somebody else registered first", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWalletDuring("eth_sendTransaction", registerElsewhere)
      yield* holdNft(account.address)

      const { value } = yield* Write.send(Identity.register({ nft, fileUrl })).pipe(Effect.provide(layer))

      assert.strictEqual(value.agentId, newestAgentId + 2n)
    }))
})

DevnetTest.layer(Local, { isolate: true })("Identity.get", (it) => {
  it.effect("returns the agent it made when another write of the adapter comes first", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)
      const reviewed = { ...nft, tokenId: moreTokenIds[0] }

      const { value: [, { agentId }] } = yield* Write.send([
        Reviews.star({ nft: reviewed }),
        Identity.register({ nft, fileUrl })
      ]).pipe(Effect.provide(layer))

      assert.strictEqual(agentId, newestAgentId + 1n)
    }))

  it.effect("returns the newest of an NFT's agents, and the others apart", () =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet()

      const identity = yield* Identity.get({ nft: { chainId: 1, ...twiceRegisteredName } }).pipe(Effect.provide(layer))

      assert.strictEqual(identity?.agentId, 55642n)
      assert.deepStrictEqual(identity?.otherAgentIds, [55641n])
    }))

  it.effect.each([
    { title: "another collection", token: ape },
    { title: "the same collection", token: kitty }
  ])("ignores an agent of an NFT of $title the indexer names", ({ token }) =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet({}, { indexer: indexing([57013n]) })

      assert.isNull(yield* Identity.get({ nft: { chainId: 1, ...token } }).pipe(Effect.provide(layer)))
    }))
})

DevnetTest.layer(Local, { isolate: true })("Identity.setFileUrl", (it) => {
  it.effect("changes the file of the agent the same send registers", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)

      yield* Write.send([
        Identity.register({ nft, fileUrl }),
        Identity.setFileUrl({ nft, fileUrl: "https://example.com/momo-2.json" })
      ]).pipe(Effect.provide(layer))

      // The same calls through the Promise API.
      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(layer))
      const third = Identity.setFileUrl({ nft, fileUrl: "https://example.com/momo-3.json" })
      const second = yield* Effect.promise(() => PromiseIdentity.get(awakened, { nft }))
      yield* Effect.promise(() => PromiseWrite.send(awakened, third))
      const last = yield* Effect.promise(() => PromiseIdentity.get(awakened, { nft }))

      assert.strictEqual(second?.fileUrl, "https://example.com/momo-2.json")
      assert.strictEqual(last?.fileUrl, "https://example.com/momo-3.json")
    }))

  it.effect("refuses an NFT without an agent, another NFT's agent, and a sender who does not hold it", () =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet()
      const change = (
        options: { readonly nft: typeof nft | (typeof awakenedKitty & { chainId: 1 }); agentId?: bigint }
      ) => code(Write.send(Identity.setFileUrl({ fileUrl, ...options })))

      const codes = yield* Effect.all([
        change({ nft }),
        change({ nft, agentId: 57013n }),
        change({ nft: { chainId: 1, ...awakenedKitty } })
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, ["NOT_REGISTERED", "NOT_REGISTERED", "NOT_HOLDER"])
    }))

  // The sender may change both of its agents, so the chain refuses nothing.
  it.effect("says which other agent of the sender got the change when that one took the expected ID", () =>
    Effect.gen(function*() {
      const sibling = { ...ape, tokenId: moreTokenIds[0] }
      const { account, layer } = yield* withWalletDuring(
        "wallet_sendCalls",
        registerOutside(sibling),
        { atomic: true }
      )
      yield* holdNft(account.address)
      yield* holdNft(account.address, sibling)

      const error = yield* Effect.flip(
        Write.send([Identity.register({ nft, fileUrl }), Identity.setFileUrl({ nft, fileUrl })])
      ).pipe(Effect.provide(layer))

      assert.deepInclude(error.reason, {
        _tag: "AgentIdTaken",
        agentId: newestAgentId + 2n,
        changedAgentId: newestAgentId + 1n,
        isRetryable: false
      })
    }))

  it.effect("leaves the sender's other agent alone when the wallet sends one call at a time", () =>
    Effect.gen(function*() {
      const sibling = { ...ape, tokenId: moreTokenIds[0] }
      const { account, layer } = yield* withWalletDuring(
        "eth_sendTransaction",
        registerOutside(sibling)
      )
      yield* holdNft(account.address)
      yield* holdNft(account.address, sibling)

      const refused = yield* code(
        Write.send([
          Identity.register({ nft, fileUrl }),
          Identity.setFileUrl({ nft, fileUrl: "https://example.com/2" })
        ])
      ).pipe(Effect.provide(layer))

      const other = yield* Identity.get({ nft: { chainId: 1, ...sibling } }).pipe(Effect.provide(layer))
      assert.strictEqual(refused, "PLAN_STALE")
      assert.strictEqual(other?.fileUrl, "https://example.com/outside.json")
    }))

  it.effect("says so when somebody else took the expected agent ID, changes nothing, and works again", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWalletDuring("wallet_sendCalls", registerElsewhere, { atomic: true })
      yield* holdNft(account.address)
      const send = Write.send([Identity.register({ nft, fileUrl }), Identity.setFileUrl({ nft, fileUrl })]).pipe(
        Effect.provide(layer)
      )

      const refused = yield* code(send)
      const before = yield* Identity.get({ nft }).pipe(Effect.provide(layer))
      const { value: [{ agentId }] } = yield* send

      const after = yield* Identity.get({ nft }).pipe(Effect.provide(layer))
      assert.strictEqual(refused, "AGENT_ID_TAKEN")
      assert.isNull(before)
      assert.strictEqual(after?.agentId, agentId)
    }))
})
