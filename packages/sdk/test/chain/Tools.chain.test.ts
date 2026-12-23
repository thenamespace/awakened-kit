import { type AwakenedError, Deployments, type Tools as PromiseTools } from "@awakened-fun/sdk"
import { NftWallet, Tools, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { http, HttpResponse } from "msw"
import { type Address, decodeFunctionData, encodeFunctionData, type Hash, keccak256, toBytes, zeroHash } from "viem"

import { kitty, newestToolId, nft as ape, toolAbi, usdc } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, mistyped, other, sent, spender, withPeople, withWallet } from "./clients.test-utils.ts"
import { failure, server, useServer } from "./x402.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const { toolRegistry } = Deployments.ethereum.contracts
const origin = "https://tools.example.com"
const url = `${origin}/.well-known/ai-tool/floor-price.json`
const type = "https://ercs.ethereum.org/ERCS/erc-8257#tool-manifest-v1"

const manifest = {
  name: "floor-price",
  description: "The lowest price of a collection.",
  endpoint: `${origin}/floor-price`,
  inputs: { type: "object" },
  outputs: {}
} as const satisfies PromiseTools.ManifestInput

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(failure(effect), ({ code }) => code)

// A schema that goes `levels` deep.
const nested = (levels: number, wrap: (inner: object) => Record<string, unknown>): Record<string, unknown> =>
  levels === 1 ? {} : wrap(nested(levels - 1, wrap))

const serve = (body: unknown, at: string = url) => server.use(http.get(at, () => HttpResponse.json(body as object)))

const register = (metadataURI: string, hash: Hash) =>
  Write.fromCalls({
    operation: "Test.registerTool",
    calls: [{
      to: toolRegistry,
      data: encodeFunctionData({
        abi: toolAbi,
        functionName: "registerTool",
        args: [metadataURI, hash, "0x0000000000000000000000000000000000000000"]
      })
    }]
  })

useServer()

DevnetTest.layer(Local, { isolate: true })("Tools", (it) => {
  it.effect("publishes a tool as the NFT's wallet, changes it, and removes it for good", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer } = yield* withWallet()
      yield* holdNft(account.address)
      const via = NftWallet.via({ nft })

      yield* Effect.gen(function*() {
        const wallet = yield* NftWallet.getAddress({ nft })
        yield* Write.send(NftWallet.create({ nft }))
        const { value: first } = yield* Write.send(Tools.publish({ url, manifest }), { via })
        serve(first.manifest)
        const tool = yield* Tools.get({ toolId: first.toolId })
        const { value: second } = yield* Write.send(
          Tools.update({ toolId: first.toolId, url, manifest: { ...tool.manifest, version: "2.0.0" } }),
          { via }
        )
        const stale = yield* failure(Tools.get({ toolId: first.toolId }))
        serve(second.manifest)
        const updated = yield* Tools.get({ toolId: first.toolId })
        const stored = yield* ethereum.use((client) =>
          client.readContract({
            address: toolRegistry,
            abi: toolAbi,
            functionName: "getToolConfig",
            args: [first.toolId]
          })
        )
        yield* Write.send(Tools.remove({ toolId: first.toolId }), { via })
        const removed = yield* failure(Tools.get({ toolId: first.toolId }))

        assert.deepStrictEqual(tool, {
          chainId: 1,
          toolId: first.toolId,
          creator: wallet,
          url,
          hash: first.hash,
          access: "everyone",
          manifest: { ...manifest, type, creatorAddress: wallet.toLowerCase() as Address }
        })
        assert.deepInclude(stale, { code: "MANIFEST_NOT_VERIFIED", check: "hash" })
        assert.strictEqual(updated.manifest.version, "2.0.0")
        assert.deepStrictEqual([stored.creator, stored.metadataURI, stored.manifestHash], [wallet, url, second.hash])
        assert.deepInclude(removed, { code: "TOOL_NOT_FOUND", toolId: first.toolId })
      }).pipe(Effect.provide(layer))
    }))

  it.effect("gives each of two tools published together its own ID", () =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet({ atomic: true })
      const at = (slug: string) => `${origin}/.well-known/ai-tool/${slug}.json`

      const [first, second] = yield* Effect.gen(function*() {
        const { value: [a, b] } = yield* Write.send([
          Tools.publish({ url: at("a"), manifest: { ...manifest, name: "a" } }),
          Tools.publish({ url: at("b"), manifest: { ...manifest, name: "b" } })
        ])
        serve(a.manifest, at("a"))
        serve(b.manifest, at("b"))

        return yield* Effect.all([Tools.get({ toolId: a.toolId }), Tools.get({ toolId: b.toolId })])
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual([first.manifest.name, second.manifest.name], ["a", "b"])
    }))

  // The two manifests of ERC-8257 with their hashes, written here with other capitals, another order and the port.
  it.effect.each(
    [
      {
        name: "the free tool",
        hash: "0x9a0f34405d7907b4c0ceebd23f293d9a1aa31c38e81d5c197e415cb8c16fed5f",
        url: "https://TOOLS.example.com:443/.well-known/ai-tool/nft-price-oracle.json",
        stored: "https://tools.example.com/.well-known/ai-tool/nft-price-oracle.json",
        input: {
          version: "1.0.0",
          name: "nft-price-oracle",
          description: "Returns estimated floor price for any NFT collection.",
          endpoint: "https://TOOLS.example.com:443/nft-price-oracle",
          inputs: {
            type: "object",
            required: ["collection", "chainId"],
            properties: {
              collection: { type: "string", description: "Contract address" },
              chainId: { type: "integer" }
            }
          },
          outputs: {
            type: "object",
            properties: { floorPriceEth: { type: "string" }, updatedAt: { type: "string", format: "date-time" } }
          },
          image: "https://tools.example.com/nft-price-oracle/icon.png",
          featuredImage: "https://tools.example.com/nft-price-oracle/featured.png",
          tags: ["nft", "pricing", "oracle"],
          creatorAddress: "0xAbCDeFAbcdef1234567890aBCDEfABcdEF123456"
        }
      },
      {
        name: "the paid tool",
        hash: "0xa71ef83ee66b702edb44f121510f8969e353df40b1e1587f8288fe6d352b448b",
        url: "https://tools.example.com/.well-known/ai-tool/premium-analytics.json",
        stored: "https://tools.example.com/.well-known/ai-tool/premium-analytics.json",
        input: {
          name: "premium-analytics",
          description: "Advanced portfolio analytics for NFT holders.",
          endpoint: "https://tools.example.com/premium-analytics",
          inputs: {
            type: "object",
            properties: { wallet: { type: "string", description: "Wallet address to analyze" } },
            required: ["wallet"]
          },
          outputs: { type: "object", properties: { totalValue: { type: "string" }, breakdown: { type: "array" } } },
          version: "1.0.0",
          tags: ["analytics", "portfolio"],
          pricing: [
            {
              amount: "20000",
              asset: "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
              recipient: "eip155:8453:0xABCDEF0123456789abcdef0123456789abcdef01",
              protocol: "x402"
            },
            {
              amount: "20000",
              asset: `eip155:1/erc20:${usdc}`,
              recipient: "eip155:1:0xabcdef0123456789abcdef0123456789abcdef01",
              protocol: "x402"
            }
          ],
          creatorAddress: "0xabcdef0123456789abcdef0123456789abcdef01"
        }
      }
    ] as const
  )("registers the hash ERC-8257 gives for $name", ({ hash, input, stored, url }) =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet(undefined, { wallet: undefined })

      const { calls } = yield* Write.prepare(Tools.publish({ url, manifest: input })).pipe(Effect.provide(layer))

      assert.deepStrictEqual(
        calls.map(({ data = "0x", to }) => [to, decodeFunctionData({ abi: toolAbi, data }).args.slice(0, 2)]),
        [[toolRegistry, [stored, hash]]]
      )
    }))

  it.effect("lets the holders of a collection use a tool, and says when a tool's rule is broken", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet()
      yield* holdNft(account.address)

      const { access, asked, open } = yield* Effect.gen(function*() {
        const { value: { manifest: served, toolId } } = yield* Write.send(Tools.publish({ url, manifest }))
        serve(served)
        const ask = (address: Address) => Tools.canUse({ toolId, account: address })
        const everyone = yield* ask(spender)
        yield* Write.send(Tools.setAccess({ toolId, access: { holdersOf: [kitty.address, ape.address] } }))
        const { access } = yield* Tools.get({ toolId })
        const holders = yield* Effect.all([ask(account.address), ask(spender)])
        // A token has a name, as a rule does, and does not say who can use a tool.
        yield* Write.send(Tools.setAccess({ toolId, access: { predicate: usdc } }))
        const broken = yield* ask(account.address)
        yield* Write.send(Tools.setAccess({ toolId, access: "everyone" }))

        return { access, asked: [everyone, ...holders, broken], open: yield* ask(spender) }
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(access, { holdersOf: [kitty.address, ape.address] })
      assert.deepStrictEqual([...asked, open], ["yes", "yes", "no", "unknown", "yes"])
    }))

  it.effect("lets only its creator change a tool, and sends nothing for access nobody could have", () =>
    Effect.gen(function*() {
      const { layer, otherLayer, wallet } = yield* withPeople
      const { value: { toolId } } = yield* Write.send(Tools.publish({ url, manifest })).pipe(Effect.provide(otherLayer))

      const refused = yield* Effect.all([
        code(Write.send(Tools.update({ toolId, url, manifest }))),
        code(Write.send(Tools.setAccess({ toolId, access: "everyone" }))),
        code(Write.send(Tools.remove({ toolId }))),
        code(Write.send(Tools.remove({ toolId: toolId + 1n }))),
        code(Tools.canUse({ toolId: toolId + 1n, account: spender })),
        code(Tools.canUse({ toolId: -1n, account: spender })),
        code(Tools.canUse({ toolId, account: mistyped }))
      ]).pipe(Effect.provide(layer))
      const invalid = yield* Effect.all([
        code(Write.send(Tools.setAccess({ toolId, access: { holdersOf: [] } }))),
        code(Write.send(Tools.setAccess({ toolId, access: { holdersOf: Array(11).fill(ape.address) } }))),
        code(Write.send(Tools.setAccess({ toolId, access: { holdersOf: [spender] } }))),
        code(Write.send(Tools.setAccess({ toolId, access: { predicate: spender } }))),
        code(Write.send(Tools.publish({ url, manifest, predicate: spender })))
      ]).pipe(Effect.provide(otherLayer))

      assert.deepStrictEqual(refused, [
        "NOT_TOOL_CREATOR",
        "NOT_TOOL_CREATOR",
        "NOT_TOOL_CREATOR",
        "TOOL_NOT_FOUND",
        "TOOL_NOT_FOUND",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT"
      ])
      assert.deepStrictEqual(invalid, Array(5).fill("INVALID_ARGUMENT"))
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("refuses to publish what no reader would accept", () =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withWallet()
      const price = { amount: "1", asset: `eip155:1/erc20:${usdc}`, recipient: `eip155:1:${spender}`, protocol: "x402" }
      const requirement = { kind: "0xbdf8c428", data: "0x", label: "Hold one" } as const
      const cases: ReadonlyArray<readonly [string, Partial<PromiseTools.ManifestInput>, string?]> = [
        ["another domain", {}, "https://tools.example.org/.well-known/ai-tool/floor-price.json"],
        ["another path", {}, `${origin}/floor-price.json`],
        ["a bad slug", {}, `${origin}/.well-known/ai-tool/Floor.json`],
        ["a query", {}, `${url}?v=2`],
        ["another creator", { creatorAddress: other.address }],
        ["no https", { endpoint: "http://tools.example.com/floor-price" }],
        ["no name", { name: "" }],
        ["a control character", { name: "floor\u0000price" }],
        ["a long description", { description: "a".repeat(501) }],
        ["a tag twice", { tags: ["nft", "nft"] }],
        ["no prices in the list", { pricing: [] }],
        ["a decimal price", { pricing: [{ ...price, amount: "0.02" }] }],
        ["a price above any token", { pricing: [{ ...price, amount: "9".repeat(78) }] }],
        ["a price on two chains", { pricing: [{ ...price, recipient: `eip155:8453:${spender}` }] }],
        ["a price for nobody", { pricing: [{ ...price, recipient: `eip155:1:0x${"0".repeat(40)}` }] }],
        ["a link that is no https", {
          access: { logic: "OR", requirements: [{ ...requirement, links: { buy: "javascript:alert(1)" } }] }
        }],
        ["no requirements in the list", { access: { logic: "OR", requirements: [] } }],
        ["schemas too deep", { inputs: nested(17, (items) => ({ items })) }],
        ["too many schemas", { outputs: { anyOf: Array.from({ length: 1023 }, () => ({})) } }]
      ]

      const codes = yield* Effect.forEach(cases, ([name, change, at = url]) =>
        Write.send(Tools.publish({ url: at, manifest: { ...manifest, ...change } })).pipe(
          Effect.match({ onFailure: ({ code }) => [name, code], onSuccess: () => [name, "published"] })
        )).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, cases.map(([name]) => [name, "INVALID_ARGUMENT"]))
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("takes the largest manifest the standard allows", () =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet()
      const largest: PromiseTools.ManifestInput = {
        ...manifest,
        name: "🦧".repeat(128),
        description: `${"a".repeat(498)}\n.`,
        inputs: nested(16, (inner) => ({ properties: { inner } })),
        outputs: { anyOf: Array.from({ length: 1007 }, () => ({})) },
        "io.example.note": ["cafe\u0301", 1e21, -0.5, null]
      }

      const tool = yield* Effect.gen(function*() {
        const { value } = yield* Write.send(Tools.publish({ url, manifest: largest }))
        serve(value.manifest)

        return yield* Tools.get({ toolId: value.toolId })
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(tool.manifest["io.example.note"], ["caf\u00e9", 1e21, -0.5, null])
    }))

  it.effect("rejects a tool that fails one of the standard's checks, and says which", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet()
      const creator = account.address.toLowerCase()
      const text = (name: string, by = creator, at = origin) =>
        `{"creatorAddress":"${by}","description":"d","endpoint":"${at}/x","inputs":{},"name":"${name}","outputs":{},"type":"${type}"}`
      const good = text("café")
      const utf8 = (body: string) => HttpResponse.arrayBuffer(new TextEncoder().encode(body).buffer as ArrayBuffer)
      const hashOf = (body: string) => keccak256(toBytes(body))
      const fails = (body: string) => ({ body: () => utf8(body), hash: hashOf(body) })
      const cases: ReadonlyArray<{
        readonly name: string
        readonly body: () => Response
        readonly hash: Hash
        readonly at?: string
        readonly expected: ReadonlyArray<string | undefined>
      }> = [
        { name: "nothing", ...fails(good), expected: [] },
        {
          name: "spaces, which the hash ignores",
          body: () => utf8(good.replaceAll(",", " , ")),
          hash: hashOf(good),
          expected: []
        },
        { name: "hash", body: () => utf8(good), hash: zeroHash.replace("0x0", "0x1") as Hash, expected: ["hash"] },
        { name: "byte order mark", body: () => utf8(`\u{feff}${good}`), hash: hashOf(good), expected: ["manifest"] },
        { name: "text in NFD", ...fails(text("café")), expected: ["manifest"] },
        { name: "uppercase hex", ...fails(text("x", account.address)), expected: ["manifest"] },
        { name: "no manifest", ...fails("[]"), expected: ["manifest"] },
        {
          name: "too deep to read",
          ...fails(`{"a":${"[".repeat(200_000)}${"]".repeat(200_000)}}`),
          expected: ["manifest"]
        },
        { name: "too large", ...fails(`{"a":"${"a".repeat(1_048_576)}"}`), expected: ["manifest"] },
        { name: "creator", ...fails(text("x", other.address.toLowerCase())), expected: ["creator"] },
        { name: "tool on another domain", ...fails(text("x", creator, "https://example.com")), expected: ["url"] },
        { name: "path", ...fails(good), at: `${origin}/tool.json`, expected: ["url"] },
        {
          name: "a domain that is not in ASCII",
          ...fails(good),
          at: "https://tööls.example.com/.well-known/ai-tool/x.json",
          expected: ["url"]
        },
        {
          name: "not found",
          body: () => new HttpResponse(null, { status: 404 }),
          hash: hashOf(good),
          expected: [undefined]
        },
        {
          name: "redirect",
          body: () => HttpResponse.redirect("https://example.com/tool.json", 302),
          hash: hashOf(good),
          expected: [undefined]
        }
      ]

      const failed = yield* Effect.forEach(cases, ({ at = url, body, hash, name }, index) =>
        Effect.gen(function*() {
          server.use(
            http.get(at, body),
            http.get("https://example.com/tool.json", () => utf8(good))
          )
          yield* Write.send(register(at, hash))

          return yield* Tools.get({ toolId: newestToolId + BigInt(index + 1) }).pipe(
            Effect.match({
              onFailure: ({ reason }) => [name, "check" in reason ? reason.check : reason.code],
              onSuccess: () => [name]
            })
          )
        })).pipe(Effect.provide(layer))

      assert.deepStrictEqual(
        failed,
        cases.map(({ expected, name }) => [name, ...expected.map((check) => check ?? "MANIFEST_UNAVAILABLE")])
      )
    }))
})
