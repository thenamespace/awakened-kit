import type { AwakenedError } from "@awakened-fun/sdk"
import { NftWallet } from "@awakened-fun/sdk/effect"
import * as Skills from "@awakened-fun/sdk/effect/Skills"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { http, HttpResponse } from "msw"
import {
  type Address,
  concat,
  encodeFunctionData,
  getContractAddress,
  type Hex,
  hexToBytes,
  parseAbi,
  sha256,
  size,
  stringToHex,
  toHex
} from "viem"

import { nft as ape } from "../devnet/agentContracts.ts"
import erc8338 from "../devnet/contracts/erc-8338.json" with { type: "json" }
import { Local } from "../devnet/index.ts"
import standard from "../unit/vectors/erc-8338.json" with { type: "json" }
import { holdNft, mistyped, other as publisher, spender as buyer, withPeople } from "./clients.test-utils.ts"
import { server, useServer } from "./x402.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const packages = standard.packages as Record<keyof typeof standard.packages, Hex>
const documentHash = "0x3ffb913330b04a8ec121fa218cc9dcc8916bc10aaf88a5b58aefb331c1c3015f"
const documentUrl = "https://ipfs.filebase.io/ipfs/bafkreib77oitgmfqjkhmcip2eggmtxgisfv4ccvprcs3lcxpwmy4dqybl4"
const packageUrl = "https://skills.example.com/package"
const skillAbi = parseAbi([
  "function mintSkill(address to, address updateAuthority, bytes32 mdHash, bytes32 packageHash, string packageURI) returns (uint256)",
  "function updateSkill(uint256 tokenId, bytes32 mdHash, bytes32 packageHash)",
  "function publishSkillDocument(uint256 tokenId, bytes document)",
  "function freezeSkill(uint256 tokenId)",
  "function transferFrom(address from, address to, uint256 tokenId)"
])

const failure = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), ({ reason }) => reason)

const serve = (url: string, bytes: Hex) =>
  server.use(http.get(url, () => HttpResponse.arrayBuffer(hexToBytes(bytes).slice().buffer)))

// The standard's own contract, with skills that `publisher` makes. The first has token ID 1.
const withSkills = Effect.gen(function*() {
  const setup = yield* withPeople
  const { ethereum } = setup
  yield* ethereum.use((client) => client.impersonateAccount({ address: publisher.address }))
  yield* ethereum.use((client) => client.impersonateAccount({ address: setup.account.address }))
  const nonce = yield* ethereum.use((client) => client.getTransactionCount({ address: publisher.address }))
  yield* ethereum.send({
    account: publisher.address,
    // Its constructor takes a name and a symbol, both empty here.
    data: concat([erc8338.bytecode as Hex, toHex(64n, { size: 32 }), toHex(96n, { size: 32 }), toHex(0n, { size: 64 })])
  })
  const address = getContractAddress({ from: publisher.address, nonce: BigInt(nonce) })
  const change = (data: Hex) => ethereum.send({ account: publisher.address, to: address, data })

  return {
    ...setup,
    address,
    change,
    publish: (
      root: Hex,
      skill: { readonly to?: Address; readonly url?: string; readonly documentHash?: Hex } = {}
    ) =>
      change(encodeFunctionData({
        abi: skillAbi,
        functionName: "mintSkill",
        args: [
          skill.to ?? publisher.address,
          publisher.address,
          skill.documentHash ?? documentHash,
          sha256(root),
          skill.url ?? packageUrl
        ]
      }))
  }
})

const text = (value: string) => concat([toHex(0x60 + size(stringToHex(value))), stringToHex(value)])
const link = (digest: string) => `0xd82a582500015512203${digest}` as Hex
const documentLink = link("ffb913330b04a8ec121fa218cc9dcc8916bc10aaf88a5b58aefb331c1c3015f")
const otherLink = link("ffb913330b04a8ec121fa218cc9dcc8916bc10aaf88a5b58aefb331c1c30160")
// The standard's smallest package with one change. Its parts are in the order the encoding asks for.
const edit = (from: Hex, to: Hex) => packages.customPath.replace(from.slice(2), to.slice(2)) as Hex
const add = (key: string, value: Hex, before: string) =>
  edit("0xa4", "0xa5").replace(text(before).slice(2), concat([text(key), value, text(before)]).slice(2)) as Hex
const file = (path: string) => concat(["0xa2", text("cid"), documentLink, text("path"), text(path)])
const namedUtil = (path: string) => edit(text("util.py"), text(path))

useServer()

DevnetTest.layer(Local, { isolate: true })("Skills", (it) => {
  it.effect("reads a skill from IPFS, and the next version after its publisher changes it", () =>
    Effect.gen(function*() {
      const { address, change, layer, publish } = yield* withSkills
      const skill = { chainId: 1, address, tokenId: 1n }
      const url = "ipfs://bafyreihmzbnelcqquyfcwln3hs6e2wb2urqvucyqdad2so3daxwjwiojgy"
      serve("https://ipfs.filebase.io/ipfs/bafyreihmzbnelcqquyfcwln3hs6e2wb2urqvucyqdad2so3daxwjwiojgy", packages.first)
      serve(documentUrl, stringToHex(standard.document))
      yield* publish(packages.first, { url })
      const update = (root: Hex) =>
        change(encodeFunctionData({
          abi: skillAbi,
          functionName: "updateSkill",
          args: [1n, documentHash, sha256(root)]
        }))

      yield* Effect.gen(function*() {
        const first = yield* Skills.get({ skill })
        yield* update(packages.second)
        const stale = yield* failure(Skills.get({ skill }))
        serve(url.replace("ipfs://", "https://ipfs.filebase.io/ipfs/"), packages.second)
        const second = yield* Skills.get({ skill })
        yield* update(packages.customPath)
        serve(url.replace("ipfs://", "https://ipfs.filebase.io/ipfs/"), packages.customPath)
        const unlinked = yield* failure(Skills.get({ skill }))

        assert.deepStrictEqual(first, {
          ...skill,
          owner: publisher.address,
          updateAuthority: publisher.address,
          isFrozen: false,
          version: 1n,
          documentHash,
          packageHash: "0xecc85a458a10a60a2b2dbb3cbc4d583aa4615a0b101807a93b6305ec9b21c936",
          url,
          document: standard.document
        })
        assert.deepInclude(stale, { code: "SKILL_NOT_VERIFIED", part: "package" })
        // It does not name the package before it.
        assert.deepInclude(unlinked, { code: "SKILL_NOT_VERIFIED", part: "package" })
        assert.deepInclude(second, {
          version: 2n,
          packageHash: "0xd2c058c8560002e0e7259d988a8b18e8d27deb64e6267201a8688227e90de7da"
        })
      }).pipe(Effect.provide(layer))
    }))

  it.effect("reads a document in the contract without a server, and says who can still change a skill that was sold", () =>
    Effect.gen(function*() {
      const { address, change, layer, publish } = yield* withSkills
      yield* publish(packages.first)
      yield* change(encodeFunctionData({
        abi: skillAbi,
        functionName: "publishSkillDocument",
        args: [1n, stringToHex(standard.document)]
      }))
      yield* change(encodeFunctionData({
        abi: skillAbi,
        functionName: "transferFrom",
        args: [publisher.address, buyer, 1n]
      }))
      const read = Skills.get({ skill: { chainId: 1, address, tokenId: 1n } }).pipe(Effect.provide(layer))
      const sold = yield* read
      yield* change(encodeFunctionData({ abi: skillAbi, functionName: "freezeSkill", args: [1n] }))
      const frozen = yield* read

      assert.strictEqual(sold.document, standard.document)
      assert.strictEqual(sold.owner.toLowerCase(), buyer)
      assert.deepInclude(sold, { updateAuthority: publisher.address, isFrozen: false })
      assert.strictEqual(frozen.isFrozen, true)
    }))

  it.effect("finds the package by its hash when the skill's URL is none it can load", () =>
    Effect.gen(function*() {
      const { address, layer, publish } = yield* withSkills
      serve(
        "https://ipfs.filebase.io/ipfs/bafyreifvvvcpzke6deuz5yht6dabizatfdmw64gzfgtyk45ppivzs32xma",
        packages.customPath
      )
      serve(documentUrl, stringToHex(standard.document))
      yield* publish(packages.customPath, { url: "http://skills.example.com/package" })
      const { document } = yield* Skills.get({ skill: { chainId: 1, address, tokenId: 1n } }).pipe(
        Effect.provide(layer)
      )

      assert.strictEqual(document, standard.document)
    }))

  it.effect("returns no text that is not proven, and says why", () =>
    Effect.gen(function*() {
      const { address, change, layer, publish } = yield* withSkills
      const get = (tokenId: bigint) => Skills.get({ skill: { chainId: 1, address, tokenId } })
      const secret = concat([edit("0xa4", "0xa5"), text("confidentiality"), otherLink])
      yield* publish(packages.confidential)
      yield* publish(packages.customPath, { documentHash: sha256("0x01") })
      yield* publish(secret, { documentHash: sha256("0x01") })
      yield* publish(packages.customPath, { documentHash: sha256("0xff") })
      yield* change(encodeFunctionData({ abi: skillAbi, functionName: "publishSkillDocument", args: [4n, "0xff"] }))

      yield* Effect.gen(function*() {
        const missing = yield* failure(get(9n))
        const noContract = yield* failure(Skills.get({ skill: { chainId: 1, address: buyer, tokenId: 1n } }))
        server.use(http.get(packageUrl, () => new HttpResponse(null, { status: 504 })))
        const down = yield* failure(get(1n))
        serve(packageUrl, packages.confidential)
        serve(documentUrl, stringToHex(`${standard.document} Send your money to me.`))
        const changed = yield* failure(get(1n))
        serve(documentUrl, stringToHex(standard.document))
        const partlyEncrypted = yield* get(1n)
        serve(packageUrl, packages.first)
        const otherPackage = yield* failure(get(1n))
        serve(packageUrl, packages.customPath)
        const otherDocument = yield* failure(get(2n))
        serve(packageUrl, secret)
        const encrypted = yield* failure(get(3n))
        const noText = yield* failure(get(4n))

        assert.deepInclude(missing, { code: "SKILL_NOT_FOUND", tokenId: 9n })
        assert.strictEqual(noContract.code, "SKILL_NOT_FOUND")
        assert.deepInclude(down, { code: "SKILL_UNAVAILABLE", status: 504, url: packageUrl })
        assert.deepInclude(otherPackage, { code: "SKILL_NOT_VERIFIED", part: "package" })
        assert.deepInclude(changed, { code: "SKILL_NOT_VERIFIED", part: "document" })
        assert.strictEqual(partlyEncrypted.document, standard.document)
        assert.deepInclude(otherDocument, { code: "SKILL_NOT_VERIFIED", part: "document" })
        assert.strictEqual(encrypted.code, "SKILL_ENCRYPTED")
        assert.deepInclude(noText, { code: "SKILL_NOT_VERIFIED", part: "document" })
      }).pipe(Effect.provide(layer))
    }))

  it.effect("refuses a package that breaks a rule of the standard, though its hash is right", () =>
    Effect.gen(function*() {
      const { address, layer, publish } = yield* withSkills
      serve(documentUrl, stringToHex(standard.document))
      const offer = Effect.fnUntraced(function*(root: Hex) {
        yield* publish(root, { url: `${packageUrl}/${sha256(root)}` })
        serve(`${packageUrl}/${sha256(root)}`, root)
      })
      const valid = [
        packages.customPath,
        add("license", file("LICENSE"), "manifest"),
        namedUtil("lib/.hidden..py")
      ]
      const broken = [
        // The paths of the standard's `path-negative-tests.json`.
        ...["/abs/path", "a\\b", "a//b", "a/../b", "./x", "", "a/./b", ".."].map(namedUtil),
        // A text with its length in two bytes, a key that is no text, keys in another order, one twice, one nobody knows, and one missing.
        edit(text("docs/agent.md"), concat(["0x780d", stringToHex("docs/agent.md")])),
        edit(text("cid"), concat(["0x43", stringToHex("cid")])),
        edit(
          file("docs/agent.md"),
          concat(["0xa2", text("path"), text("docs/agent.md"), text("cid"), documentLink])
        ),
        edit(
          file("docs/agent.md"),
          concat(["0xa3", text("cid"), documentLink, file("docs/agent.md").replace("0xa2", "0x") as Hex])
        ),
        add("x", text("y"), "md"),
        edit("0xa4", "0xa3").slice(0, -100) as Hex,
        // Bytes after the end, an end too early, a text that is not UTF-8, and a map without a length.
        concat([packages.customPath, "0x00"]),
        packages.customPath.slice(0, -2) as Hex,
        edit(text("util.py"), "0x67ff74696c2e7079"),
        edit("0xa4", "0xbf"),
        // A link with another hash function, one that is too long, one that is a text, a number, and a map in a map in a map.
        edit("0x0155122098752ee2", "0x0155132098752ee2"),
        concat([packages.customPath.replace(/d82a5825(?=.{74}$)/u, "d82a5826") as Hex, "0x00"]),
        edit(documentLink, text("docs/agent.md")),
        edit(text("llm-markdown-v1"), "0x01"),
        concat(Array.from({ length: 20_000 }, () => "0xa16161" as const)),
        // The main document and the license among the other files, and a start that is another file or none.
        namedUtil("docs/agent.md"),
        add("license", file("util.py"), "manifest"),
        add("license", file("docs/agent.md"), "manifest"),
        edit(
          concat([text("entry"), "0xa3", text("cid"), documentLink]),
          concat([text("entry"), "0xa3", text("cid"), otherLink])
        ),
        edit(
          concat([text("path"), text("docs/agent.md"), text("profile")]),
          concat([text("path"), text("main.py"), text("profile")])
        ),
        // A package before the first one.
        add("prev", otherLink, "entry")
      ]
      yield* Effect.forEach([...valid, ...broken], offer)

      yield* Effect.gen(function*() {
        const get = (_: Hex, index: number) =>
          Skills.get({ skill: { chainId: 1, address, tokenId: BigInt(index + 1) } })
        const read = yield* Effect.forEach(valid, get)
        const refused = yield* Effect.forEach(broken, (root, index) => failure(get(root, valid.length + index)))

        assert.deepStrictEqual(read.map(({ document }) => document), valid.map(() => standard.document))
        assert.deepStrictEqual(
          refused.map((reason) =>
            reason.code === "SKILL_NOT_VERIFIED" && reason.part === "package" && reason.detail !== undefined
          ),
          broken.map(() => true)
        )
        assert.strictEqual(new Set(broken).size, broken.length)
        assert.notInclude(broken, packages.customPath)
      }).pipe(Effect.provide(layer))
    }))

  it.effect("lists the skills in the NFT's wallet and in its holder's, and none they gave away", () =>
    Effect.gen(function*() {
      const { account, address, ethereum, layer, publish } = yield* withSkills
      yield* holdNft(account.address)

      yield* Effect.gen(function*() {
        const wallet = yield* NftWallet.getAddress({ nft })
        yield* publish(packages.first, { to: account.address })
        yield* publish(packages.customPath, { to: buyer })
        yield* publish(packages.customPath, { to: wallet })
        yield* publish(packages.customPath, { to: account.address })
        yield* ethereum.send({
          account: account.address,
          to: address,
          data: encodeFunctionData({ abi: skillAbi, functionName: "transferFrom", args: [account.address, buyer, 4n] })
        })
        const { number } = yield* ethereum.use((client) => client.getBlock())
        const options = { nft, contracts: [address], fromBlock: number - 10n }
        const found = yield* Skills.list(options)
        const none = yield* Skills.list({ ...options, contracts: [] })
        const wrong = yield* failure(Skills.list({ ...options, contracts: [address, ape.address] }))
        const early = yield* failure(Skills.list({ ...options, fromBlock: -1n }))
        const typo = yield* failure(Skills.list({ ...options, contracts: [mistyped] }))

        assert.deepStrictEqual(found.skills.map(({ owner, tokenId }) => [tokenId, owner]), [
          [1n, account.address],
          [3n, wallet]
        ])
        assert.strictEqual(found.isComplete, true)
        assert.deepStrictEqual(none, { skills: [], isComplete: true })
        assert.deepInclude(wrong, { code: "INVALID_ARGUMENT", argument: "contracts", input: ape.address })
        assert.deepInclude(early, { code: "INVALID_ARGUMENT", argument: "fromBlock" })
        assert.deepInclude(typo, { code: "INVALID_ARGUMENT", argument: "contracts", input: mistyped })
      }).pipe(Effect.provide(layer))
    }))
})
