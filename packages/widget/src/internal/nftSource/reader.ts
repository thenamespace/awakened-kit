import * as Awakened from "@awakened-fun/sdk/Awakened"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import {
  type Address,
  BaseError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  type Hex,
  parseAbi
} from "viem"
import { readContract } from "viem/actions"

/**
 * What the widget reads on an NFT's contract.
 *
 * @internal
 */
export const nftAbi = parseAbi([
  "function balanceOf(address owner) view returns (uint256)",
  "function name() view returns (string)",
  "function supportsInterface(bytes4 interfaceId) view returns (bool)",
  "function symbol() view returns (string)",
  "function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)",
  "function tokenURI(uint256 tokenId) view returns (string)",
  "function uri(uint256 id) view returns (string)"
])

/**
 * A read that failed. `isAnswer` when the contract gave it: it has no such function, or refused.
 *
 * @internal
 */
export class ReadFailure extends Data.TaggedError("ReadFailure")<{
  readonly isAnswer: boolean
  /** Never the whole error: viem's has the RPC's URL in it, which often has a key. */
  readonly detail: string
}> {}

const failureOf = (error: unknown): ReadFailure => {
  if (!(error instanceof BaseError)) return new ReadFailure({ isAnswer: false, detail: "the read failed" })

  const answer = error.walk((cause) =>
    cause instanceof ContractFunctionRevertedError || cause instanceof ContractFunctionZeroDataError
  )

  return new ReadFailure({ isAnswer: answer !== null, detail: error.shortMessage })
}

/** @internal */
export const read = <A>(call: () => Promise<A>): Effect.Effect<A, ReadFailure> =>
  Effect.tryPromise({ try: call, catch: failureOf })

/**
 * Whether the contract says that it has an interface (ERC-165). One that is older than ERC-165 says nothing, which reads as no.
 *
 * @internal
 */
export const supports = (
  client: Awakened.ViemClient,
  address: Address,
  interfaceId: Hex
): Effect.Effect<boolean, ReadFailure> =>
  read(() => readContract(client, { address, abi: nftAbi, functionName: "supportsInterface", args: [interfaceId] }))
    .pipe(
      Effect.catchIf(({ isAnswer }) => isAnswer, () => Effect.succeed(false))
    )

/**
 * The client a chain is read with, or `undefined` when the SDK's client cannot reach the chain.
 *
 * @internal
 */
export const clientOf = (awakened: Awakened.Awakened, chainId: number): Awakened.ViemClient | undefined =>
  Result.getOrUndefined(Result.try(() => Awakened.viemClient(awakened, { chainId })))
