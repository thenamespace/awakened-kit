import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import { type Address, getAddress, hexToBigInt, hexToBytes, isAddressEqual, pad, sha256, toEventSelector } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as Nft from "../../Nft.ts"
import * as SkillError from "../../SkillError.ts"
import type * as Skills from "../../Skills.ts"
import { nftAbi, skillAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { loadBytes, toHttpsUrl } from "../http/load.ts"
import { nftContext } from "../nft/reader.ts"
import { contextOf, walletAddress } from "../nftWallet/address.ts"
import { readHistory, requireBlock } from "../nftWallet/history.ts"
import { probeContract, readContract } from "../rpc/readContract.ts"
import type { Reader } from "../rpc/reader.ts"
import { hashIn, packageLink, parse, toCid } from "./package.ts"

const skillInterface = "0x734553a6"
const transfer = toEventSelector("Transfer(address,address,uint256)")
// What IPFS stores as one block, which is what a link leads to.
const maxBytes = 2_097_152
const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })

// `undefined` when the contract has no such skill, or is no contract for skills.
const readSkill = (
  reader: Reader,
  { address, chainId, tokenId }: Nft.Nft
): Effect.Effect<Skills.Skill | undefined, ReadError> => {
  const ask = { address, abi: skillAbi, args: [tokenId] } as const

  return Effect.map(
    Effect.all([
      probeContract(reader, { ...ask, functionName: "skillOf" }),
      probeContract(reader, { ...ask, functionName: "skillURI" }),
      probeContract(reader, { ...ask, functionName: "updateAuthorityOf" }),
      probeContract(reader, { ...ask, functionName: "isSkillFrozen" }),
      probeContract(reader, { ...ask, functionName: "ownerOf" })
    ], { concurrency: "unbounded" }),
    ([binding, url, updateAuthority, isFrozen, owner]) =>
      binding === undefined || url === undefined || updateAuthority === undefined || isFrozen === undefined
        || owner === undefined
        ? undefined
        : {
          chainId,
          address,
          tokenId,
          owner,
          updateAuthority,
          isFrozen,
          version: binding.version,
          documentHash: binding.mdHash,
          packageHash: binding.packageHash,
          url
        }
  )
}

/** @internal */
export const get = Effect.fn("Skills.get")(function*(
  awakened: Awakened.Awakened,
  options: Skills.get.Parameters
): Effect.fn.Return<Skills.Loaded, Skills.get.ErrorType> {
  const { nft, reader } = yield* nftContext(awakened, options.skill, { operation: "Skills.get" })
  const failed = (reason: SkillError.Reason) =>
    new SkillError.SkillError({ reason, ...reader.context, contract: nft.address })
  const [skill, stored] = yield* Effect.all([
    readSkill(reader, nft),
    // It reverts for a skill without a document onchain, and most contracts do not have it.
    probeContract(reader, { address: nft.address, abi: skillAbi, functionName: "skillDocument", args: [nft.tokenId] })
  ], { concurrency: "unbounded" })
  if (skill === undefined) return yield* failed(new SkillError.SkillNotFound({ tokenId: nft.tokenId }))

  const { documentHash, packageHash, url, version } = skill
  const { gateways } = awakened.config
  const load = (from: string) =>
    Effect.mapError(
      loadBytes(awakened, from, { maxBytes, accept: "*/*" }),
      ({ cause, detail, status }) => failed(new SkillError.SkillUnavailable({ url: from, status, detail, cause }))
    )
  const unverified = (part: SkillError.SkillNotVerified["part"], detail?: string) =>
    failed(new SkillError.SkillNotVerified({ part, detail }))
  const fromPackage = Effect.gen(function*() {
    const ipfs = `${gateways.ipfs}/ipfs/`
    const root = yield* load(toHttpsUrl(url, gateways) ?? `${ipfs}${toCid(packageLink(packageHash))}`)
    if (sha256(root) !== packageHash) return yield* unverified("package")
    const { document, isConfidential } = yield* Effect.fromResult(
      Result.mapError(parse(root, version), (detail) => unverified("package", detail))
    )
    if (hashIn(document) !== documentHash) {
      return yield* isConfidential ? failed(new SkillError.SkillEncrypted({})) : unverified("document")
    }

    return yield* load(`${ipfs}${toCid(document)}`)
  })
  const bytes = stored === undefined ? yield* fromPackage : hexToBytes(stored)
  if (sha256(bytes) !== documentHash) return yield* unverified("document")
  const document = yield* Effect.try({
    try: () => text.decode(bytes),
    catch: () => unverified("document", "it is not UTF-8")
  })

  return { ...skill, document }
})

/** @internal */
export const list = Effect.fn("Skills.list")(function*(
  awakened: Awakened.Awakened,
  options: Skills.list.Parameters
): Effect.fn.Return<Skills.Listed, Skills.list.ErrorType> {
  const { contracts, fromBlock = BigInt(0) } = options
  const context = yield* contextOf(awakened, options, "Skills.list")
  const { nft, reader } = context
  yield* requireBlock(fromBlock, reader.context)
  yield* Effect.forEach(contracts, (contract) => requireAddress("contracts", contract, reader.context))
  const wallet = walletAddress(context, { nft })
  const [holder, supported] = yield* Effect.all([
    readContract(reader, { address: nft.address, abi: nftAbi, functionName: "ownerOf", args: [nft.tokenId] }),
    Effect.forEach(
      contracts,
      (address) =>
        probeContract(reader, { address, abi: skillAbi, functionName: "supportsInterface", args: [skillInterface] }),
      { concurrency: "unbounded" }
    )
  ], { concurrency: "unbounded" })
  const wrong = contracts.find((_, index) => supported[index] !== true)
  if (wrong !== undefined) {
    return yield* invalidArgument("contracts", wrong, "it is no contract for skills (ERC-8338)", reader.context)
  }

  const isOurs = (owner: Address) => isAddressEqual(owner, holder) || isAddressEqual(owner, wallet)
  const { isComplete, logs } = yield* readHistory(
    reader,
    { address: contracts, topics: [transfer, null, [pad(holder), pad(wallet)]] },
    fromBlock
  )
  const received = new Map(Arr.map(logs, ({ address, topics: [, , , tokenId = "0x0"] }) => [
    `${address}${tokenId}`,
    { chainId: nft.chainId, address: getAddress(address), tokenId: hexToBigInt(tokenId) }
  ]))
  const skills = yield* Effect.forEach([...received.values()], (skill) => readSkill(reader, skill), {
    concurrency: "unbounded"
  })

  return { items: Arr.filter(skills, Predicate.isNotUndefined).filter(({ owner }) => isOurs(owner)), isComplete }
})
