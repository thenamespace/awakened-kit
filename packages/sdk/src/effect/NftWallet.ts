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
import * as balances from "../internal/nftWallet/balances.ts"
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
 * What reading or creating a wallet fails with; see `NftWallet.ErrorType` in the Promise API.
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

/**
 * What an NFT's wallet has; see `NftWallet.Balances` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Balances = Root.Balances

/**
 * Reads what the NFT's wallet has; see `NftWallet.getBalances` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getBalances = (
  options: Root.getBalances.Parameters
): Effect.Effect<Balances, ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => balances.getBalances(awakened, options))

/**
 * Types of `NftWallet.send`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace send {
  /**
   * One thing the wallet sends; see `NftWallet.send.Call` in the Promise API.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Call = Root.send.Call

  /**
   * Options for `NftWallet.send`; see `NftWallet.send.Options` in the Promise API.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Options = Root.send.Options

  /**
   * What the writes that send from the wallet fail with; see `NftWallet.send.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.send.ErrorType
}

/**
 * Sends money or calls contracts from the NFT's wallet; see `NftWallet.send` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const send: (options: send.Options) => Write.Write<void, send.ErrorType> = Root.send

/**
 * Types of `NftWallet.transferToken`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace transferToken {
  /**
   * Options for `NftWallet.transferToken`; see `NftWallet.transferToken.Options` in the Promise API.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Options = Root.transferToken.Options
}

/**
 * Sends an ERC-20 token from the NFT's wallet; see `NftWallet.transferToken` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const transferToken: (options: transferToken.Options) => Write.Write<void, send.ErrorType> = Root.transferToken

/**
 * Types of `NftWallet.transferNft`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace transferNft {
  /**
   * Options for `NftWallet.transferNft`; see `NftWallet.transferNft.Options` in the Promise API.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Options = Root.transferNft.Options
}

/**
 * Sends an NFT that the NFT's wallet holds; see `NftWallet.transferNft` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const transferNft: (options: transferNft.Options) => Write.Write<void, send.ErrorType> = Root.transferNft

/**
 * Types of `NftWallet.via`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace via {
  /**
   * What `NftWallet.via` adds to the errors of a write; see `NftWallet.via.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.via.ErrorType
}

/**
 * Makes any write come from the NFT's wallet; see `NftWallet.via` in the Promise API.
 *
 * @stability unstable
 * @category routes
 * @since 0.1.0
 */
export const via: (options: Selection) => Write.Write.Via<via.ErrorType> = Root.via
