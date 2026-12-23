/**
 * The wallet an NFT owns (ERC-6551), with the client read from the `Awakened` service and failures in the error
 * channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"
import type { Address, Hex, TypedData } from "viem"

import * as reads from "../internal/nftWallet/address.ts"
import * as balances from "../internal/nftWallet/balances.ts"
import * as exposure from "../internal/nftWallet/exposure.ts"
import * as locking from "../internal/nftWallet/lock.ts"
import * as signing from "../internal/nftWallet/signature.ts"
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

/**
 * Types of `NftWallet.sponsoredVia`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace sponsoredVia {
  /**
   * What the holder signed; see `NftWallet.sponsoredVia.Operation` in the Promise API.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Operation = Root.sponsoredVia.Operation

  /**
   * Options for `NftWallet.sponsoredVia`; see `NftWallet.sponsoredVia.Options` in the Promise API.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Options = Root.sponsoredVia.Options

  /**
   * What `NftWallet.sponsoredVia` adds to the errors of a write; see `NftWallet.sponsoredVia.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.sponsoredVia.ErrorType
}

/**
 * Makes any write come from the NFT's wallet while somebody else pays the gas; see `NftWallet.sponsoredVia` in the
 * Promise API.
 *
 * @stability unstable
 * @category routes
 * @since 0.1.0
 */
export const sponsoredVia: (
  options: sponsoredVia.Options
) => Write.Write.Via<sponsoredVia.ErrorType> = Root.sponsoredVia

/**
 * Types of `NftWallet.signMessage`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace signMessage {
  /**
   * What signing for the NFT's wallet fails with; see `NftWallet.signMessage.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.signMessage.ErrorType
}

/**
 * Signs a message as the NFT's wallet; see `NftWallet.signMessage` in the Promise API.
 *
 * @stability unstable
 * @category signing
 * @since 0.1.0
 */
export const signMessage = (
  options: Root.signMessage.Parameters
): Effect.Effect<Hex, signMessage.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => signing.signMessage(awakened, options))

/**
 * Signs EIP-712 typed data as the NFT's wallet; see `NftWallet.signTypedData` in the Promise API.
 *
 * @stability unstable
 * @category signing
 * @since 0.1.0
 */
export const signTypedData = <
  const T extends TypedData | Record<string, unknown>,
  P extends keyof T | "EIP712Domain"
>(options: Root.signTypedData.Parameters<T, P>): Effect.Effect<Hex, signMessage.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => signing.signTypedData(awakened, options))

/**
 * Checks whether the NFT's wallet accepts a signature; see `NftWallet.isValidSignature` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const isValidSignature = (
  options: Root.isValidSignature.Parameters
): Effect.Effect<boolean, ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => signing.isValidSignature(awakened, options))

/**
 * What `NftWallet.lock` returns; see `NftWallet.Locked` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Locked = Root.Locked

/**
 * Types of `NftWallet.lock`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace lock {
  /**
   * Options for `NftWallet.lock`; see `NftWallet.lock.Options` in the Promise API.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Options = Root.lock.Options
}

/**
 * Locks the NFT's wallet for a time. **There is no unlock**, and payments by signature and open allowances go on; see
 * `NftWallet.lock` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const lock: (options: lock.Options) => Write.Write<Locked, send.ErrorType> = Root.lock

/**
 * Reads when the lock of the NFT's wallet ends, or `null`; see `NftWallet.getLock` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getLock = (options: Selection): Effect.Effect<Date | null, ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => locking.getLock(awakened, options))

/**
 * Who may take what from the NFT's wallet; see `NftWallet.Exposure` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Exposure = Root.Exposure

/**
 * Lists who may take tokens and NFTs from the NFT's wallet, locked or not; see `NftWallet.getExposure` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getExposure = (
  options: Root.getExposure.Parameters
): Effect.Effect<Exposure, ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => exposure.getExposure(awakened, options))
