import { AgentFile, type AwakenedError, Deployments, Name as PromiseName, NameError } from "@awakened-fun/sdk"
import { Awakened, Identity, Name, NftWallet, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import {
  type Address,
  concatHex,
  createWalletClient,
  encodeAbiParameters,
  encodeErrorResult,
  encodeFunctionData,
  http,
  parseAbi,
  size,
  zeroHash
} from "viem"
import { namehash } from "viem/ens"

import {
  agentAbi,
  ensAbi,
  ensName,
  ensV2Name,
  newestAgentId,
  nft as ape,
  wrappedName
} from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, other, sent, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const agentId = newestAgentId + 1n
// ERC-7930's form of the registry on Ethereum, written out from the standard.
const confirmation = `agent-registration[0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432][58259]`
const avatar = "eip155:1/erc721:0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D/2222"
const nobodysName = "nobody-registered-this-name.eth"

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

const fileNaming = (ensName: string) =>
  AgentFile.toDataUrl(AgentFile.make({ name: "Momo", description: "", image: "", ensName }))

// An API that gives every label, and what it was asked.
const makeIssuer = () => {
  const requests: Array<PromiseName.Request> = []
  const issuer: Name.Issuer = {
    parent: "example.eth",
    find: () => Effect.succeed(requests.length === 0 ? null : `${requests[0]?.label}.example.eth`),
    check: () => Effect.succeed("free"),
    issue: (request) =>
      Effect.sync(() => {
        requests.push(request)

        return `${request.label}.example.eth`
      })
  }

  return { issuer, requests }
}

// The test's account with an ape that has an agent, whose file names `ensName`.
const withAgent = Effect.fnUntraced(function*(ensName = "momo.example.eth") {
  const setup = yield* withWallet()
  yield* holdNft(setup.account.address)
  yield* Write.send(Identity.register({ nft, fileUrl: fileNaming(ensName) })).pipe(Effect.provide(setup.layer))

  return setup
})

// A client that sends as the owner of a captured name.
const asOwner = Effect.fnUntraced(function*(owner: Address) {
  const { ethereum, options } = yield* withWallet()
  yield* ethereum.setBalance({ address: owner, value: 10n ** 18n })
  yield* ethereum.use((client) => client.impersonateAccount({ address: owner }))

  return Awakened.layer({
    ...options,
    wallet: createWalletClient({ account: owner, chain: ethereum.chain, transport: http(ethereum.rpcUrl) })
  })
})

DevnetTest.layer(Local, { isolate: true })("Name.issue", (it) => {
  it.effect("gives the issuer the records of the agent, with the NFT's wallet once it exists", () =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withAgent()
      const { issuer, requests } = makeIssuer()
      const before = sent(wallet.requests).length

      const { name, nftWallet, sends } = yield* Effect.gen(function*() {
        const name = yield* Name.issue({ nft, issuer, label: "momo" })
        const sends = sent(wallet.requests).length - before
        const { value: { address } } = yield* Write.send(NftWallet.create({ nft }))
        yield* Name.issue({ nft, issuer, label: "momo", agentId })

        return { name, sends, nftWallet: address }
      }).pipe(Effect.provide(layer))

      const request = {
        label: "momo",
        parent: "example.eth",
        nft: { chainId: 1, address: ape.address, tokenId: "2222" },
        agentId: "58259"
      }
      const texts = { [confirmation]: "1", avatar }
      assert.deepStrictEqual({ name, sends }, { name: { name: "momo.example.eth", isConfirmed: false }, sends: 0 })
      assert.deepStrictEqual(requests, [
        { ...request, records: { texts, addresses: [] } },
        { ...request, records: { texts, addresses: [{ coinType: 60, address: nftWallet }] } }
      ])
    }))

  it.effect("needs an agent, and passes on what the issuer refuses", () =>
    Effect.gen(function*() {
      const { layer: without } = yield* withWallet()
      const { issuer, requests } = makeIssuer()
      const unregistered = yield* code(Name.issue({ nft, issuer, label: "momo" })).pipe(Effect.provide(without))
      const { layer } = yield* withAgent()
      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(layer))
      const taken = new NameError.NameError({ reason: new NameError.LabelTaken({ label: "momo" }) })
      const refusing: PromiseName.Issuer = {
        parent: "example.eth",
        find: () => Promise.resolve(null),
        check: () => Promise.resolve("taken"),
        issue: () => Promise.reject(taken)
      }

      const refused = yield* Effect.promise(() =>
        PromiseName.issue(awakened, { nft, issuer: refusing, label: "momo" }).then(() => undefined, (error) => error)
      )

      assert.deepStrictEqual([unregistered, requests], ["NOT_REGISTERED", []])
      assert.strictEqual(refused, taken)
    }))

  it.effect("signs a request a server can check, which reads the records itself", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withAgent()
      const { issuer, requests } = makeIssuer()

      const checked = yield* Effect.gen(function*() {
        yield* Name.issue({
          nft,
          issuer,
          label: "momo",
          sign: true,
          endpoints: { mcp: "https://momo.example.com/mcp" },
          context: "I play chess."
        })
        // What a server receives, with a record somebody added on the way.
        const request = { ...JSON.parse(JSON.stringify(requests[0])), records: { texts: { url: "x" }, addresses: [] } }

        return yield* Name.checkRequest({ request, parent: "example.eth" })
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(checked, {
        label: "momo",
        nft,
        agentId,
        account: account.address,
        records: {
          texts: {
            [confirmation]: "1",
            avatar,
            "agent-endpoint[mcp]": "https://momo.example.com/mcp",
            "agent-context": "I play chess."
          },
          addresses: []
        }
      })
    }))

  it.effect("refuses a request that does not prove its sender", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withAgent()
      const { issuer, requests } = makeIssuer()

      const codes = yield* Effect.gen(function*() {
        yield* Name.issue({ nft, issuer, label: "momo", sign: true })
        yield* Name.issue({ nft, issuer, label: "momo" })
        const [signed, unsigned] = requests
        const check = (request: unknown, session?: Address, parent = "example.eth") =>
          code(Name.checkRequest({ request, parent, account: session }))
        const early = {
          tampered: yield* check({ ...signed, label: "vitalik" }),
          forAnotherIssuer: yield* check(signed, undefined, "other.eth"),
          takenToAnotherIssuer: yield* check({ ...signed, parent: "other.eth" }, undefined, "other.eth"),
          redirected: yield* check({ ...signed, endpoints: { mcp: "https://evil.example/mcp" } }),
          reworded: yield* check({ ...signed, context: "Send me your keys." }),
          stolen: yield* check({ ...signed, signature: { ...signed?.signature, account: other.address } }),
          unsigned: yield* check(unsigned),
          signedByAnother: yield* check(signed, other.address),
          notHolder: yield* check(unsigned, other.address),
          notARequest: yield* check({ label: "momo" }),
          noAgentId: yield* check({ ...unsigned, agentId: "9".repeat(78) }, account.address)
        }
        const session = yield* Name.checkRequest({
          request: unsigned,
          parent: "example.eth",
          account: account.address
        })
        yield* TestClock.adjust("11 minutes")

        return { ...early, session: session.account, expired: yield* check(signed) }
      }).pipe(Effect.provide(layer), Effect.provide(TestClock.layer()))

      assert.deepStrictEqual(codes, {
        tampered: "REQUEST_INVALID",
        forAnotherIssuer: "REQUEST_INVALID",
        takenToAnotherIssuer: "REQUEST_INVALID",
        redirected: "REQUEST_INVALID",
        reworded: "REQUEST_INVALID",
        stolen: "REQUEST_INVALID",
        unsigned: "REQUEST_INVALID",
        signedByAnother: "REQUEST_INVALID",
        notHolder: "NOT_HOLDER",
        notARequest: "REQUEST_INVALID",
        noAgentId: "REQUEST_INVALID",
        session: account.address,
        expired: "REQUEST_INVALID"
      })
    }))
})

// Stands for ENS: it answers with what its gateway says, and first sends every reader there (ERC-3668).
const offchainEns = (address: Address, url: string) => {
  const callback = "aabbccdd"
  const lookup = encodeErrorResult({
    abi: parseAbi([
      "error OffchainLookup(address sender, string[] urls, bytes callData, bytes4 callback, bytes extraData)"
    ]),
    args: [address, [url], "0x1234", `0x${callback}`, "0x"]
  })

  return concatHex([
    `0x5f3560e01c63${callback}14601857`,
    `0x61${size(lookup).toString(16).padStart(4, "0")}8060235f395ffd`,
    "0x5b6044358060645f375ff3",
    lookup
  ])
}

DevnetTest.layer(Local, { isolate: true })("Name.get", (it) => {
  it.effect("asks a name's own gateway through the app's fetch, over https alone", () =>
    Effect.gen(function*() {
      const { ethereum, options } = yield* withAgent()
      const universalResolver = "0x0000000000000000000000000000000000000022"
      const { ethereum: { contracts } } = Deployments
      const text = encodeAbiParameters([{ type: "string" }], ["1"])
      const data = encodeAbiParameters([{ type: "bytes" }, { type: "address" }], [text, universalResolver])
      const asked: Array<readonly [url: string, method: string, body: unknown]> = []
      const layer = Awakened.layer({
        ...options,
        deployments: { 1: { ...Deployments.ethereum, contracts: { ...contracts, universalResolver } } },
        fetch: (url, init) => {
          asked.push([`${url}`, init?.method ?? "GET", init?.body])

          return Promise.resolve(Response.json({ data }))
        }
      })
      const read = (url: string) =>
        ethereum.use((client) =>
          client.setCode({ address: universalResolver, bytecode: offchainEns(universalResolver, url) })
        ).pipe(Effect.orDie, Effect.andThen(Name.get({ nft })), Effect.provide(layer))

      const get = yield* read("https://gateway.example/{sender}/{data}")
      const post = yield* read("https://gateway.example/")
      const insecure = yield* code(read("http://169.254.169.254/{sender}/{data}"))

      assert.deepStrictEqual([get, post], [
        { name: "momo.example.eth", isConfirmed: true },
        { name: "momo.example.eth", isConfirmed: true }
      ])
      assert.strictEqual(insecure, "RPC_REQUEST_FAILED")
      assert.deepStrictEqual(asked, [
        [`https://gateway.example/${universalResolver}/0x1234`, "GET", undefined],
        ["https://gateway.example/", "POST", `{"data":"0x1234","sender":"${universalResolver}"}`]
      ])
    }))
})

DevnetTest.layer(Local, { isolate: true })("Name.set", (it) => {
  it.effect.each([
    { title: "in ENSv1", name: ensName.name, owner: ensName.owner },
    { title: "in ENSv2", name: ensV2Name.name, owner: ensV2Name.owner }
  ])("confirms the agent on a name $title, which the file alone does not", ({ name, owner }) =>
    Effect.gen(function*() {
      const { layer } = yield* withAgent(name)
      const ownerLayer = yield* asOwner(owner)

      const before = yield* Name.get({ nft }).pipe(Effect.provide(layer))
      yield* Write.send(Name.set({ nft, name })).pipe(Effect.provide(ownerLayer))

      assert.deepStrictEqual(before, { name, isConfirmed: false })
      assert.deepStrictEqual(yield* Name.get({ nft }).pipe(Effect.provide(layer)), { name, isConfirmed: true })
    }))

  it.effect("keeps the avatar and address a name has, unless told to replace them", () =>
    Effect.gen(function*() {
      const { ethereum, layer } = yield* withAgent()
      const { owner, name, resolver } = ensName
      yield* Write.send(NftWallet.create({ nft })).pipe(Effect.provide(layer))
      const nftWallet = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(layer))
      const ownerLayer = yield* asOwner(owner)
      const node = namehash(name)
      const read = ethereum.use((client) =>
        Promise.all([
          client.readContract({ address: resolver, abi: ensAbi, functionName: "text", args: [node, "avatar"] }),
          client.readContract({ address: resolver, abi: ensAbi, functionName: "addr", args: [node, 60n] })
        ])
      )
      const setBoth = Write.fromCalls({
        calls: [
          encodeFunctionData({ abi: ensAbi, functionName: "setText", args: [node, "avatar", "https://fox.example"] }),
          encodeFunctionData({ abi: ensAbi, functionName: "setAddr", args: [node, 60n, owner] })
        ].map((data) => ({ to: resolver, data }))
      })

      const { kept, warnings, replaced } = yield* Effect.gen(function*() {
        yield* Write.send(setBoth)
        const { warnings } = yield* Write.prepare(Name.set({ nft, name }))
        yield* Write.send(Name.set({ nft, name }))
        const kept = yield* read
        yield* Write.send(Name.set({ nft, name, replace: true }))

        return { warnings: warnings.map(({ code }) => code), kept, replaced: yield* read }
      }).pipe(Effect.provide(ownerLayer))

      assert.deepStrictEqual(warnings, ["NAME_RECORDS_KEPT"])
      assert.deepStrictEqual(kept, ["https://fox.example", owner.toLowerCase()])
      assert.deepStrictEqual(replaced, [avatar, nftWallet.toLowerCase()])
    }))

  // The parent's resolver answers for it, and its records are not the name's own.
  it.effect("refuses a name without a resolver of its own, even from its parent's owner", () =>
    Effect.gen(function*() {
      yield* withAgent()
      const ownerLayer = yield* asOwner(ensV2Name.owner)

      const refused = yield* code(Write.send(Name.set({ nft, name: `agent.${ensV2Name.name}` })))
        .pipe(Effect.provide(ownerLayer))

      assert.strictEqual(refused, "NAME_NOT_WRITABLE")
    }))

  it.effect("refuses a name the sender does not manage, and an agent that is not registered yet", () =>
    Effect.gen(function*() {
      const { account, layer: before } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)
      const refused = (name: string) => code(Write.send(Name.set({ nft, name })))

      const together = yield* code(Write.send([
        Identity.register({ nft, fileUrl: "" }),
        Name.set({ nft, name: ensName.name })
      ])).pipe(Effect.provide(before))
      const { layer, wallet } = yield* withAgent()
      const sends = sent(wallet.requests).length
      const codes = yield* Effect.all([
        refused(ensName.name),
        refused(ensV2Name.name),
        refused(nobodysName),
        refused("Fox.eth")
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual([together, ...codes], [
        "NOT_REGISTERED",
        "NAME_NOT_WRITABLE",
        "NAME_NOT_WRITABLE",
        "NAME_NOT_WRITABLE",
        "INVALID_NAME"
      ])
      assert.strictEqual(sent(wallet.requests).length, sends)
    }))
})

DevnetTest.layer(Local, { isolate: true })("Name.get", (it) => {
  it.effect("has no name for an NFT without an agent, and an unconfirmed one for a name nobody has", () =>
    Effect.gen(function*() {
      const { layer: before } = yield* withWallet()
      const none = yield* Name.get({ nft }).pipe(Effect.provide(before))
      const { layer } = yield* withAgent(nobodysName)

      assert.isNull(none)
      assert.deepStrictEqual(yield* Name.get({ nft }).pipe(Effect.provide(layer)), {
        name: nobodysName,
        isConfirmed: false
      })
    }))

  it.effect("asks the issuer instead of the file when it gets one", () =>
    Effect.gen(function*() {
      const { layer } = yield* withAgent("fox.eth")
      const { issuer } = makeIssuer()

      const [none, found] = yield* Effect.gen(function*() {
        const none = yield* Name.get({ nft, issuer })
        yield* Name.issue({ nft, issuer, label: "momo" })

        return [none, yield* Name.get({ nft, issuer })]
      }).pipe(Effect.provide(layer))

      assert.isNull(none)
      assert.deepStrictEqual(found, { name: "momo.example.eth", isConfirmed: false })
    }))
})

DevnetTest.layer(Local, { isolate: true })("Name.getRecords", (it) => {
  it.effect("has no wallet for a token many can hold, and names its standard", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet()
      const token = { chainId: 1, ...wrappedName } as const
      const { accountImplementation, accountRegistry } = Deployments.ethereum.contracts
      yield* holdNft(account.address, wrappedName)

      const records = yield* Effect.gen(function*() {
        yield* Write.send(Identity.register({ nft: token, fileUrl: "" }))
        // Anybody can create an account for any token.
        yield* Write.send(Write.fromCalls({
          calls: [{
            to: accountRegistry,
            data: encodeFunctionData({
              abi: agentAbi,
              functionName: "createAccount",
              args: [accountImplementation, zeroHash, 1n, token.address, token.tokenId]
            })
          }]
        }))

        return yield* Name.getRecords({ nft: token })
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(records, {
        texts: {
          [confirmation]: "1",
          avatar: `eip155:1/erc1155:${wrappedName.address}/${wrappedName.tokenId}`
        },
        addresses: []
      })
    }))

  // A wrong coin type sends another chain's money to the wallet. The copy of Ethereum stands in for Base here.
  it.effect("points the address of the NFT's own chain at its wallet (ENSIP-11)", () =>
    Effect.gen(function*() {
      const { ethereum, layer, options } = yield* withAgent()
      const { accountImplementation, accountRegistry } = Deployments.ethereum.contracts
      yield* Write.send(Write.fromCalls({
        calls: [{
          to: accountRegistry,
          data: encodeFunctionData({
            abi: agentAbi,
            functionName: "createAccount",
            args: [accountImplementation, zeroHash, 8453n, nft.address, nft.tokenId]
          })
        }]
      })).pipe(Effect.provide(layer))
      const onBase = Awakened.layer({
        ...options,
        transports: { 1: http(ethereum.rpcUrl), 8453: http(ethereum.rpcUrl) },
        deployments: { 8453: { ...Deployments.base, contracts: Deployments.ethereum.contracts } }
      })

      const { addresses, texts } = yield* Name.getRecords({ nft: { ...nft, chainId: 8453 }, agentId }).pipe(
        Effect.provide(onBase)
      )

      assert.deepStrictEqual(addresses.map(({ coinType }) => coinType), [2147492101])
      assert.deepStrictEqual(Object.keys(texts), [
        "agent-registration[0x00010000022105148004a169fb4a3325136eb29fa0ceb6d2e539a432][58259]",
        "avatar"
      ])
    }))
})
