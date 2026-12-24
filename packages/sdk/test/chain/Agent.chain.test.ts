import { Agent as PromiseAgent, AgentFile, Indexer } from "@awakened-fun/sdk"
import { Agent, Awakened, Identity, Name, NftWallet, Payments, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect, Result } from "effect"
import { createWalletClient, http } from "viem"

import { awakenedKitty, ensName, nft as ape, punk, wrappedName } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, nodeBehind, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const file = AgentFile.make({
  name: "Momo",
  description: "Naps.",
  image: "ipfs://bafymomo/1.png",
  ensName: ensName.name
})

DevnetTest.layer(Local, { isolate: true })("Agent.get", (it) => {
  it.effect("tells an NFT without an agent from one with an agent, a wallet and a name", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, options } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)
      yield* ethereum.setBalance({ address: ensName.owner, value: 10n ** 18n })
      yield* ethereum.use((client) => client.impersonateAccount({ address: ensName.owner }))
      const nameOwner = Awakened.layer({
        ...options,
        wallet: createWalletClient({ account: ensName.owner, chain: ethereum.chain, transport: http(ethereum.rpcUrl) })
      })

      const { asleep, awake, registered, unconfirmed, wallet } = yield* Effect.gen(function*() {
        const asleep = yield* Agent.get({ nft })
        const { value: [registered, { address }] } = yield* Write.send([
          Identity.register({ nft, file }),
          NftWallet.create({ nft }),
          Payments.set({ nft })
        ])
        const unconfirmed = yield* Agent.get({ nft })
        yield* Effect.provide(Write.send(Name.set({ nft, name: ensName.name })), nameOwner)
        const awakened = yield* Awakened.Awakened
        const awake = yield* Effect.promise(() => PromiseAgent.get(awakened, { nft }))

        return { asleep, registered, unconfirmed: unconfirmed.ensName, awake, wallet: address }
      }).pipe(Effect.provide(layer))

      const token = {
        nft,
        holder: account.address,
        standard: "erc721",
        profileError: null,
        ensNameError: null
      } as const
      assert.deepStrictEqual(asleep, {
        ...token,
        identity: null,
        wallet: { address: wallet, isCreated: false },
        paymentAddress: null,
        profile: null,
        ensName: null
      })
      assert.isNull(unconfirmed)
      assert.deepStrictEqual(awake, {
        ...token,
        identity: { ...registered, fileUrl: AgentFile.toDataUrl(file), otherAgentIds: [] },
        wallet: { address: wallet, isCreated: true },
        paymentAddress: wallet,
        profile: { name: "Momo", description: "Naps.", image: "https://ipfs.filebase.io/ipfs/bafymomo/1.png" },
        ensName: "fox.eth"
      })
    }))

  it.effect("keeps the agent when its file does not load, and says why", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet()
      yield* holdNft(account.address)

      const { agentId, agent } = yield* Effect.gen(function*() {
        const { value: { agentId } } = yield* Write.send(Identity.register({ nft, fileUrl: "file:///momo.json" }))

        return { agentId, agent: yield* Agent.get({ nft }) }
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual([agent.identity?.agentId, agent.profile, agent.profileError?.code], [
        agentId,
        null,
        "FILE_INVALID"
      ])
      assert.deepStrictEqual([agent.ensName, agent.ensNameError?.code], [null, "FILE_INVALID"])
    }))

  it.effect("asks the RPC three times for an NFT without an agent, five times with one, and no more often for a list", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, options } = yield* withWallet()
      yield* holdNft(account.address)
      const requests: Array<string> = []
      const counted = Awakened.layer({
        ...options,
        transports: nodeBehind(ethereum, ({ method }) => requests.push(method))
      })

      yield* Effect.provide(Agent.get({ nft }), counted)
      const asleep = requests.splice(0)
      yield* Effect.provide(Write.send(Identity.register({ nft, fileUrl: "{\"name\":\"Momo\"}" })), layer)
      yield* Effect.provide(Agent.get({ nft }), counted)
      const awake = requests.splice(0)
      yield* Effect.provide(
        Agent.getMany({ nfts: [nft, { ...nft, tokenId: 2223n }, { ...nft, tokenId: 2224n }] }),
        counted
      )

      assert.deepStrictEqual([asleep.length, awake.length, requests.length], [3, 5, 5])
    }))

  it.effect("fails when nobody can say whether the NFT has an agent", () =>
    Effect.gen(function*() {
      const indexer = Indexer.fromPromise({
        id: "offline",
        getAgents: () => Promise.reject(new Error("offline"))
      })
      const { layer } = yield* withWallet({}, { indexer })

      const error = yield* Effect.flip(Agent.get({ nft })).pipe(Effect.provide(layer))

      assert.strictEqual(error._tag, "IndexerError")
    }))
})

DevnetTest.layer(Local, { isolate: true })("Agent.getMany", (it) => {
  it.effect("answers in order, with the error of an NFT in its place", () =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet()
      const nfts = [awakenedKitty, punk, wrappedName, ape].map((token) => ({ chainId: 1, ...token }))

      const { agents, listed } = yield* Effect.gen(function*() {
        const awakened = yield* Awakened.Awakened

        return {
          agents: yield* Agent.getMany({ nfts }),
          listed: yield* Effect.promise(() => PromiseAgent.getMany(awakened, { nfts: nfts.slice(0, 2) }))
        }
      }).pipe(Effect.provide(layer))

      const summary = agents.map(Result.match({
        onFailure: (error) => error.code,
        onSuccess: (agent) => [agent.standard, agent.identity?.agentId, agent.holder === null, agent.wallet === null]
      }))
      assert.deepStrictEqual(summary, [
        ["erc721", 57013n, false, false],
        "TOKEN_NOT_SUPPORTED",
        ["erc1155", undefined, true, true],
        ["erc721", undefined, false, false]
      ])
      assert.deepStrictEqual(
        listed.map(({ agent, error }) => [agent?.identity?.agentId, error?.code]),
        [[57013n, undefined], [undefined, "TOKEN_NOT_SUPPORTED"]]
      )
    }))

  it.effect("reads an NFT next to contracts that burn all the gas they get", () =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet()
      const punks = [1n, 2n, 3n, 4n].map((tokenId) => ({ chainId: 1, address: punk.address, tokenId }))

      const answers = yield* Agent.getMany({ nfts: [...punks, nft] }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(
        answers.map(Result.match({ onFailure: (error) => error.code, onSuccess: ({ standard }) => standard })),
        ["TOKEN_NOT_SUPPORTED", "TOKEN_NOT_SUPPORTED", "TOKEN_NOT_SUPPORTED", "TOKEN_NOT_SUPPORTED", "erc721"]
      )
    }))
})
