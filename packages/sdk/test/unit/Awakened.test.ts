import { Awakened, ConfigError, Deployments, Write } from "@awakened-fun/sdk"
import { Agent, Awakened as EffectAwakened, Write as EffectWrite } from "@awakened-fun/sdk/effect"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { createPublicClient, createWalletClient, custom, http } from "viem"
import { privateKeyToAccount } from "viem/accounts"
import { base, foundry, mainnet, robinhood, sepolia } from "viem/chains"

import manifest from "../../package.json" with { type: "json" }

const signer = privateKeyToAccount("0x0123456789012345678901234567890123456789012345678901234567890123")
const devnet: Deployments.Deployment = { ...Deployments.ethereum, name: "devnet", chainId: foundry.id }
const write = Write.fromCalls({ calls: [{ to: "0x00000000000000000000000000000000000000cc", data: "0x" }] })

describe("Awakened", () => {
  it("reports the version in package.json", () => {
    assert.strictEqual(Awakened.version, manifest.version)
  })

  it("knows the contracts of four chains and fills every default", () => {
    const awakened = Awakened.make({ chain: mainnet })

    assert.isTrue(Awakened.isAwakened(awakened))
    assert.deepStrictEqual(awakened.chain, { id: 1, name: "Ethereum" })
    assert.deepStrictEqual(Object.keys(awakened.deployments), ["1", "4663", "8453", "11155111"])
    assert.isUndefined(awakened.account)
    assert.deepInclude(awakened.config, {
      batch: { multicall: { batchSize: 16_384, wait: 0 } },
      blockTag: "latest",
      simulate: true
    })
  })

  it("adds the deployment of another chain to the built-in ones", () => {
    const awakened = Awakened.make({ chain: foundry, deployments: { [foundry.id]: devnet } })

    assert.strictEqual(awakened.deployments[foundry.id], devnet)
    assert.strictEqual(awakened.deployments[base.id], Deployments.base)
  })

  it("keys a client by its chain, lowercase account and indexer", () => {
    const account = "0xAbCdEf0123456789aBCdEf0123456789AbcDEF01"

    assert.strictEqual(Awakened.cacheKey(Awakened.make({ chain: mainnet })), "1::adapterscan:default")
    assert.strictEqual(Awakened.cacheKey(Awakened.make({ chain: mainnet, indexer: null })), "1::")
    assert.strictEqual(
      Awakened.cacheKey(Awakened.make({ chain: base, account })),
      "8453:0xabcdef0123456789abcdef0123456789abcdef01:adapterscan:default"
    )
  })

  // A key that kept the first account would let answers cached for one account serve the next.
  it.effect("keys a wallet getter's client by the account of the wallet it returned last", () =>
    Effect.gen(function*() {
      // A wallet on another chain, so each send stops at the chain check right after asking for the wallet.
      const walletOf = (account: `0x${string}`) =>
        createWalletClient({ account, chain: base, transport: custom({ request: () => Promise.resolve("0x2105") }) })
      let current = walletOf("0x00000000000000000000000000000000000000aa")
      const awakened = Awakened.make({ chain: mainnet, indexer: null, switchChain: false, wallet: () => current })
      const send = Effect.flip(Effect.tryPromise(() => Write.send(awakened, write)))

      const before = Awakened.cacheKey(awakened)
      yield* send
      const first = Awakened.cacheKey(awakened)
      current = walletOf("0x00000000000000000000000000000000000000bb")
      yield* send

      assert.strictEqual(before, "1::")
      assert.strictEqual(first, "1:0x00000000000000000000000000000000000000aa:")
      assert.strictEqual(Awakened.cacheKey(awakened), "1:0x00000000000000000000000000000000000000bb:")
    }))

  it.effect.each(
    [
      ["UnknownChain", "no deployment for the main chain", { chain: foundry }],
      ["InvalidDeployment", "a deployment under another chain's ID", {
        chain: mainnet,
        deployments: { [foundry.id]: Deployments.ethereum }
      }],
      ["InvalidDeployment", "an address that is not one", {
        chain: mainnet,
        deployments: {
          1: { ...Deployments.ethereum, contracts: { ...Deployments.ethereum.contracts, adapter: "0x12" } }
        }
      }],
      ["ChainNotConfigured", "no transport for the main chain, and no public RPC", { chain: mainnet, publicRpc: false }]
    ] satisfies ReadonlyArray<readonly [string, string, Awakened.Awakened.Options]>
  )("fails with %s for %s", ([reason, , options]) =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(EffectAwakened.make(options))

      assert.strictEqual(error.reason._tag, reason)
    }))

  it.effect("reaches a testnet only when the app named one, so nobody passes a free NFT for a real one", () =>
    Effect.gen(function*() {
      const nft = { chainId: sepolia.id, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D", tokenId: 1n } as const
      const refusing = custom({ request: () => Promise.reject(new Error("no network")) }, { retryCount: 0 })
      const read = (transports: Awakened.Awakened.Options["transports"]) =>
        Agent.get({ nft }).pipe(
          Effect.provide(EffectAwakened.layer({ chain: mainnet, indexer: null, transports })),
          Effect.flip,
          Effect.map(({ code }) => code)
        )

      assert.strictEqual(yield* read({}), "CHAIN_NOT_CONFIGURED")
      assert.strictEqual(yield* read({ [sepolia.id]: refusing }), "RPC_REQUEST_FAILED")
      // A client of the testnet needs no transport, as on any other chain.
      assert.strictEqual(Awakened.make({ chain: sepolia }).chain.id, 11_155_111)
    }))

  it("throws the same ConfigError from the Promise API", () => {
    assert.throws(() => Awakened.make({ chain: foundry }), ConfigError.ConfigError)
  })

  it.effect("fails with InvalidOption for a viem client without a chain", () =>
    Effect.gen(function*() {
      const client = createPublicClient({ transport: http("http://127.0.0.1:1") })
      const error = yield* Effect.flip(EffectAwakened.fromViem(client))

      assert.deepInclude(error.reason, { _tag: "InvalidOption", option: "client.chain" })
    }))

  it("takes the chain and the signer of a viem client", () => {
    const client = createWalletClient({ account: signer, chain: robinhood, transport: http("http://127.0.0.1:1") })

    const awakened = Awakened.fromViem(client)

    assert.strictEqual(awakened.chain.id, 4663)
    assert.strictEqual(awakened.account, signer.address)
  })

  it("reaches the other chains it knows through their public RPC, one client per chain", () => {
    const awakened = Awakened.make({ chain: mainnet })

    const client = Awakened.viemClient(awakened, { chainId: base.id })

    assert.strictEqual(client.chain?.id, base.id)
    assert.strictEqual(Awakened.viemClient(awakened, { chainId: base.id }), client)
  })

  it.effect("fails with ChainNotConfigured for a chain it cannot reach, to read or to sign on", () =>
    Effect.gen(function*() {
      const elsewhere = Write.fromCalls({ chainId: 999_999, calls: [{ to: signer.address, data: "0x" }] })

      const read = yield* Effect.flip(EffectAwakened.viemClient({ chainId: 999_999 }))
      const sent = yield* Effect.flip(EffectWrite.send(elsewhere))

      assert.strictEqual(read.reason._tag, "ChainNotConfigured")
      assert.strictEqual(sent.reason._tag, "ChainNotConfigured")
    }).pipe(Effect.provide(EffectAwakened.layer({ chain: mainnet, account: signer }))))

  it("inspects without its clients", () => {
    const awakened = Awakened.make({ chain: mainnet, account: signer })

    assert.deepStrictEqual(JSON.parse(JSON.stringify(awakened)), {
      _id: "Awakened",
      chain: { id: 1, name: "Ethereum" },
      account: signer.address
    })
  })
})
