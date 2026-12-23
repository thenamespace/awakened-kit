import * as Effect from "effect/Effect"
import { type Address, zeroHash } from "viem"

import * as AgentError from "../../AgentError.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as Nft from "../../Nft.ts"
import type * as NftWallet from "../../NftWallet.ts"
import { accountAbi, accountRegistryAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { readToken, type Token } from "../nft/token.ts"
import { probeContract, readContract } from "../rpc/readContract.ts"

/**
 * The arguments both functions of the ERC-6551 registry take.
 *
 * @internal
 */
export const accountArgs = ({ contracts, nft }: NftContext, options: NftWallet.Selection) =>
  [
    options.implementation ?? contracts.accountImplementation,
    options.salt ?? zeroHash,
    BigInt(nft.chainId),
    nft.address,
    nft.tokenId
  ] as const

/**
 * The address of the NFT's wallet, whether it exists or not.
 *
 * @internal
 */
export const walletAddress = (
  context: NftContext,
  options: NftWallet.Selection
): Effect.Effect<Address, ReadError> =>
  readContract(context.reader, {
    address: context.contracts.accountRegistry,
    abi: accountRegistryAbi,
    functionName: "account",
    args: accountArgs(context, options)
  })

/**
 * The NFT the account at `address` says it belongs to, or `undefined` when no account is there.
 *
 * @internal
 */
export const readAccountToken = (
  { reader }: NftContext,
  address: Address
): Effect.Effect<Nft.Nft | undefined, ReadError> =>
  Effect.map(
    probeContract(reader, { address, abi: accountAbi, functionName: "token" }),
    (token) => token === undefined ? undefined : { chainId: Number(token[0]), address: token[1], tokenId: token[2] }
  )

/**
 * Whether the wallet exists. It answers `token()` when it does, so this shares a multicall with other reads.
 *
 * @internal
 */
export const isWalletCreated = (context: NftContext, address: Address): Effect.Effect<boolean, ReadError> =>
  Effect.map(readAccountToken(context, address), (token) => token !== undefined)

/**
 * Fails with `NoSingleOwner` for a token many people can hold: its wallet would answer to nobody.
 *
 * @internal
 */
export const requireSingleOwner = (
  { nft, reader }: NftContext,
  { standard }: Token
): Effect.Effect<void, AgentError.AgentError> =>
  standard === "erc721" ? Effect.void : Effect.fail(
    new AgentError.AgentError({
      reason: new AgentError.NoSingleOwner({ standard }),
      ...reader.context,
      contract: nft.address
    })
  )

/**
 * The context of a read about the NFT's wallet, once it can have one.
 *
 * @internal
 */
export const contextOf = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  options: NftWallet.Selection,
  operation: string
) {
  const context = yield* nftContext(awakened, options.nft, { operation })
  yield* requireSingleOwner(context, yield* readToken(context))

  return context
})

/** @internal */
export const getAddress = Effect.fn("NftWallet.getAddress")(function*(
  awakened: Awakened.Awakened,
  options: NftWallet.Selection
): Effect.fn.Return<Address, NftWallet.ErrorType> {
  const context = yield* contextOf(awakened, options, "NftWallet.getAddress")

  return yield* walletAddress(context, options)
})

/** @internal */
export const isCreated = Effect.fn("NftWallet.isCreated")(function*(
  awakened: Awakened.Awakened,
  options: NftWallet.Selection
): Effect.fn.Return<boolean, NftWallet.ErrorType> {
  const context = yield* contextOf(awakened, options, "NftWallet.isCreated")

  return yield* isWalletCreated(context, yield* walletAddress(context, options))
})
