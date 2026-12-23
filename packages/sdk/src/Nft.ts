/**
 * Points at one NFT: its chain, its contract and its token ID.
 *
 * An `Nft` is a plain object, so an app can write one by hand. Use `make` when
 * the values come from outside, such as a URL or a form: it checks each field and
 * returns the contract address with its checksum.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Data from "effect/Data"
import * as Result from "effect/Result"
import { type Address, getAddress, isAddress, maxUint256 } from "viem"

/**
 * One NFT on one chain.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Nft {
  readonly chainId: number
  readonly address: Address
  readonly tokenId: bigint
}

/**
 * A field that cannot belong to an NFT.
 *
 * **Details**
 *
 * `field` names the first field that failed and `input` is the value it had.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class InvalidNft extends Data.TaggedError("InvalidNft")<{
  readonly field: keyof Nft
  readonly input: unknown
}> {
  override get message(): string {
    return `${String(this.input)} is not a valid NFT ${this.field}`
  }
}

/**
 * Checks the parts of an NFT reference and returns it with a checksummed address.
 *
 * **Gotchas**
 *
 * It does not read the chain, so the contract or the token may not exist. A
 * mixed-case address with a wrong checksum is refused, because it is usually a
 * typing mistake.
 *
 * **Example** (Pointing at an NFT)
 *
 * ```ts import.meta.vitest
 * import { Nft } from "@awakened/sdk"
 * import * as Result from "effect/Result"
 *
 * const nft = Result.getOrThrow(Nft.make({
 *   chainId: 1,
 *   address: "0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d",
 *   tokenId: 2222n
 * }))
 * nft.address // => "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D"
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const make = (options: {
  readonly chainId: number
  readonly address: string
  readonly tokenId: bigint
}): Result.Result<Nft, InvalidNft> => {
  if (!Number.isSafeInteger(options.chainId) || options.chainId <= 0) {
    return Result.fail(new InvalidNft({ field: "chainId", input: options.chainId }))
  }
  if (!isAddress(options.address)) {
    return Result.fail(new InvalidNft({ field: "address", input: options.address }))
  }
  if (options.tokenId < BigInt(0) || options.tokenId > maxUint256) {
    return Result.fail(new InvalidNft({ field: "tokenId", input: options.tokenId }))
  }

  return Result.succeed({
    chainId: options.chainId,
    address: getAddress(options.address),
    tokenId: options.tokenId
  })
}
