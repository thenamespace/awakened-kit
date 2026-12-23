import {
  Agent as PromiseAgent,
  AgentFile,
  Endpoints,
  Indexer,
  type Name as PromiseName,
  type Verification
} from "@awakened-fun/sdk"
import { Agent, Awakened, Identity, Name, NftWallet, Payments, Write } from "@awakened-fun/sdk/effect"
import { afterAll, assert, beforeAll } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { http, HttpResponse, passthrough } from "msw"
import { setupServer } from "msw/node"
import { createWalletClient, encodeFunctionData, http as rpc } from "viem"
import { namehash } from "viem/ens"

import { agentAbi, ensAbi, ensName, moreTokenIds, nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, spender, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const

const server = setupServer(
  // The chains the test runs on.
  http.all("http://127.0.0.1:*/*", () => passthrough()),
  http.get(
    "https://others.example/.well-known/agent-registration.json",
    () => HttpResponse.json({ registrations: [] })
  ),
  http.get("https://example.com/momo.json", () => new HttpResponse(null, { status: 503 })),
  // A domain that knows the agent the tests register, which the captured chain gives this ID.
  http.get(
    "https://momo.example/.well-known/agent-registration.json",
    () =>
      HttpResponse.json({
        registrations: [{ agentId: 58259, agentRegistry: "eip155:1:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432" }]
      })
  )
)
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterAll(() => server.close())

const fileOf = (agentId: bigint, ensName?: string, mcp?: string) =>
  AgentFile.toDataUrl(
    AgentFile.make({
      name: "Momo",
      description: "",
      image: "",
      agent: { chainId: 1, agentId },
      ensName,
      services: Endpoints.toServicesUnsafe({ mcp })
    })
  )

// The NFT with an agent, held by the test's account.
const withAgent = Effect.gen(function*() {
  const setup = yield* withWallet({ atomic: true })
  yield* holdNft(setup.account.address)
  const { value: { agentId } } = yield* Write.send(Identity.register({ nft, fileUrl: "" })).pipe(
    Effect.provide(setup.layer)
  )

  return { ...setup, agentId }
})

// Writes the agent's records to `fox.eth`, as the account that owns the name.
const setName = Effect.fnUntraced(function*(options: Omit<PromiseName.set.Options, "nft" | "name">) {
  const { ethereum, options: client } = yield* withWallet()
  const { chain, rpcUrl } = ethereum
  yield* ethereum.setBalance({ address: ensName.owner, value: 10n ** 18n })
  yield* ethereum.use((client) => client.impersonateAccount({ address: ensName.owner }))
  const wallet = createWalletClient({ account: ensName.owner, chain, transport: rpc(rpcUrl) })
  yield* Write.send(Name.set({ nft, name: ensName.name, ...options })).pipe(
    Effect.provide(Awakened.layer({ ...client, wallet }))
  )
})

const outcomes = (verification: Verification.Verification | null) =>
  Object.fromEntries(verification?.checks.map(({ id, outcome }) => [id, outcome]) ?? [])
const find = (verification: Verification.Verification | null, id: Verification.CheckId) =>
  verification?.checks.find((check) => check.id === id)

// An agent with an ID and nothing else.
const bare = {
  "identity.bound": "passed",
  "identity.unique": "passed",
  "identity.file": "skipped",
  "identity.registration": "skipped",
  "wallet.address": "skipped",
  "wallet.access": "skipped",
  "name.record": "skipped",
  "name.address": "skipped",
  "name.claimed": "skipped",
  "payments.address": "skipped",
  "endpoint.domain": "skipped"
}

DevnetTest.layer(Local, { isolate: true })("Agent.verify", (it) => {
  it.effect("passes every check of an agent whose parts belong together", () =>
    Effect.gen(function*() {
      const { agentId, ethereum, layer } = yield* withAgent
      yield* Write.send([
        Identity.setFileUrl({ nft, fileUrl: fileOf(agentId, ensName.name, "https://momo.example/mcp") }),
        NftWallet.create({ nft }),
        Payments.set({ nft })
      ]).pipe(Effect.provide(layer))
      yield* setName({ replace: true })
      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(layer))

      const verification = yield* Effect.promise(() => PromiseAgent.verify(awakened, { nft }))

      const { blockNumber, checks, ...rest } = verification ?? assert.fail("the NFT has an agent")
      assert.deepStrictEqual(rest, { verdict: "valid", nft, agentId })
      assert.strictEqual(blockNumber, yield* ethereum.use((client) => client.getBlockNumber({ cacheTime: 0 })))
      assert.deepStrictEqual(checks.map(({ error, id, outcome }) => [id, outcome, error]), [
        ["identity.bound", "passed", null],
        ["identity.unique", "passed", null],
        ["identity.file", "passed", null],
        ["identity.registration", "passed", null],
        ["wallet.address", "passed", null],
        ["wallet.access", "passed", null],
        ["name.record", "passed", null],
        ["name.address", "passed", null],
        ["name.claimed", "passed", null],
        ["payments.address", "passed", null],
        ["endpoint.domain", "passed", null]
      ])
    }))

  it.effect("skips what the agent does not have, and answers null for an NFT without one", () =>
    Effect.gen(function*() {
      const { layer } = yield* withAgent

      const [verification, none] = yield* Effect.all([
        Agent.verify({ nft }),
        Agent.verify({ nft: { ...nft, tokenId: moreTokenIds[0] } })
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual([verification?.verdict, outcomes(verification)], ["valid", bare])
      assert.isNull(none)
    }))

  it.effect("finds an agent ID of another NFT invalid", () =>
    Effect.gen(function*() {
      const { layer } = yield* withAgent

      const verification = yield* Agent.verify({ nft, agentId: 57013n }).pipe(Effect.provide(layer))

      assert.strictEqual(verification?.verdict, "invalid")
      assert.strictEqual(find(verification, "identity.bound")?.outcome, "failed")
    }))

  it.effect("finds an agent invalid whose file has a name that does not confirm it", () =>
    Effect.gen(function*() {
      const { agentId, layer } = yield* withAgent
      yield* Write.send(Identity.setFileUrl({ nft, fileUrl: fileOf(agentId, ensName.name) })).pipe(
        Effect.provide(layer)
      )

      const verification = yield* Agent.verify({ nft }).pipe(Effect.provide(layer))

      assert.deepStrictEqual([verification?.verdict, outcomes(verification)], ["invalid", {
        ...bare,
        "identity.file": "passed",
        "identity.registration": "passed",
        "name.record": "failed",
        "name.claimed": "passed"
      }])
    }))

  it.effect("warns about what a careful app shows, and calls the agent valid", () =>
    Effect.gen(function*() {
      const { account, agentId, ethereum, layer } = yield* withAgent
      yield* Write.send([
        // The file of another agent.
        Identity.setFileUrl({ nft, fileUrl: fileOf(57013n, undefined, "https://others.example/mcp") }),
        Payments.set({ nft, to: account.address })
      ]).pipe(Effect.provide(layer))
      yield* setName({})
      yield* ethereum.send({
        account: ensName.owner,
        to: ensName.resolver,
        data: encodeFunctionData({
          abi: ensAbi,
          functionName: "setAddr",
          args: [namehash(ensName.name), 60n, spender]
        })
      })
      // The adapter lets a holder register twice, and the SDK does not.
      yield* ethereum.send({
        account,
        to: "0xde152AfB7db5373F34876E1499fbD893A82dD336",
        data: encodeFunctionData({ abi: agentAbi, functionName: "register", args: [0, nft.address, nft.tokenId, ""] })
      })
      yield* holdNft(spender)

      const verification = yield* Agent.verify({ nft, agentId, name: ensName.name }).pipe(Effect.provide(layer))

      assert.deepStrictEqual([verification?.verdict, outcomes(verification)], ["valid", {
        ...bare,
        "identity.unique": "warning",
        "identity.file": "passed",
        "identity.registration": "warning",
        "name.record": "passed",
        "name.address": "warning",
        "name.claimed": "warning",
        "payments.address": "warning",
        "endpoint.domain": "warning"
      }])
      assert.include(find(verification, "payments.address")?.message, account.address)
    }))

  it.effect("finds a wallet invalid that says it is another NFT's", () =>
    Effect.gen(function*() {
      const { ethereum, layer } = yield* withAgent
      const other = { ...nft, tokenId: moreTokenIds[0] }
      yield* Write.send(NftWallet.create({ nft: other })).pipe(Effect.provide(layer))
      const [address, wrong] = yield* Effect.all([
        NftWallet.getAddress({ nft }),
        NftWallet.getAddress({ nft: other })
      ]).pipe(Effect.provide(layer))
      const code = yield* ethereum.use((client) => client.getCode({ address: wrong }))
      yield* ethereum.use((client) => client.setCode({ address, bytecode: code ?? "0x" }))

      const verification = yield* Agent.verify({ nft }).pipe(Effect.provide(layer))

      assert.deepStrictEqual([verification?.verdict, outcomes(verification)], ["invalid", {
        ...bare,
        "wallet.address": "failed",
        "wallet.access": "passed"
      }])
    }))

  it.effect("does not know, and says why, when the server of the agent's file is down", () =>
    Effect.gen(function*() {
      const { layer } = yield* withAgent
      yield* Write.send(Identity.setFileUrl({ nft, fileUrl: "https://example.com/momo.json" })).pipe(
        Effect.provide(layer)
      )

      const verification = yield* Agent.verify({ nft }).pipe(Effect.provide(layer))

      assert.deepStrictEqual([verification?.verdict, outcomes(verification)], ["unknown", {
        ...bare,
        "identity.file": "unknown",
        "identity.registration": "unknown",
        "name.record": "unknown",
        "name.address": "unknown",
        "name.claimed": "unknown",
        "endpoint.domain": "unknown"
      }])
      assert.strictEqual(find(verification, "name.record")?.error?.code, "FILE_UNAVAILABLE")
    }))

  it.effect("warns about a file that is none, and knows the agent has no name then", () =>
    Effect.gen(function*() {
      const { layer } = yield* withAgent
      yield* Write.send(Identity.setFileUrl({ nft, fileUrl: "file:///momo.json" })).pipe(Effect.provide(layer))

      const verification = yield* Agent.verify({ nft }).pipe(Effect.provide(layer))

      assert.deepStrictEqual([verification?.verdict, outcomes(verification)], ["valid", {
        ...bare,
        "identity.file": "warning"
      }])
    }))

  it.effect("checks a given agent without the indexer, and fails when only that knows the agent", () =>
    Effect.gen(function*() {
      const { agentId, options } = yield* withAgent
      const indexer = Indexer.fromPromise({ id: "offline", getAgents: () => Promise.reject(new Error("offline")) })
      const offline = Awakened.layer({ ...options, indexer })

      const verification = yield* Agent.verify({ nft, agentId }).pipe(Effect.provide(offline))
      const error = yield* Effect.flip(Agent.verify({ nft })).pipe(Effect.provide(offline))

      assert.deepStrictEqual([verification?.verdict, outcomes(verification)], ["valid", {
        ...bare,
        "identity.unique": "unknown"
      }])
      assert.strictEqual(error.code, "INDEXER_UNAVAILABLE")
    }))
})
