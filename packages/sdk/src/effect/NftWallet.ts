/**
 * The wallet an NFT owns (ERC-6551), with the client read from the `Awakened` service and failures in the error
 * channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"
import type { Address } from "viem"

import * as reads from "../internal/nftWallet/address.ts"
import * as Root from "../NftWallet.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * Which wallet of which NFT; see `NftWallet.Selection` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Selection = Root.Selection

/**
 * What the functions of `NftWallet` fail with; see `NftWallet.ErrorType` in the Promise API.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export type ErrorType = Root.ErrorType

/**
 * What `NftWallet.create` returns; see `NftWallet.Created` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Created = Root.Created

/**
 * Reads the address of the NFT's wallet, whether it was created or not; see `NftWallet.getAddress` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getAddress = (options: Selection): Effect.Effect<Address, ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.getAddress(awakened, options))

/**
 * Checks whether the NFT's wallet exists; see `NftWallet.isCreated` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const isCreated = (options: Selection): Effect.Effect<boolean, ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.isCreated(awakened, options))

/**
 * Creates the NFT's wallet; see `NftWallet.create` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const create: (options: Selection) => Write.Write<Created, ErrorType> = Root.create
