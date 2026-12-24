/**
 * Selling an agent with its NFT, with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as buying from "../internal/sale/buy.ts"
import * as making from "../internal/sale/list.ts"
import * as listing from "../internal/sale/listing.ts"
import * as reporting from "../internal/sale/report.ts"
import type * as Nft from "../Nft.ts"
import * as Root from "../Sale.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * What is in the NFT's wallet; see `Sale.Contents` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Contents = Root.Contents

/**
 * What a `Warning` is about; see `Sale.WarningCode` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type WarningCode = Root.WarningCode

/**
 * Something a buyer should know before they pay; see `Sale.Warning` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Warning = Root.Warning

/**
 * What comes with an NFT and what does not, at one block; see `Sale.Report` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Report = Root.Report

/**
 * Types of `Sale.getReport`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getReport {
  /**
   * What `Sale.getReport` fails with; see `Sale.getReport.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.getReport.ErrorType
}

/**
 * Reads what a buyer of the NFT gets and what stays with the seller, with a warning for each risk; see `Sale.getReport` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getReport = (
  options: Root.getReport.Parameters
): Effect.Effect<Report, getReport.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reporting.getReport(awakened, options))

/**
 * Types of `Sale.reset`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace reset {
  /**
   * What `Sale.reset` fails with; see `Sale.reset.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.reset.ErrorType
}

/**
 * Removes what the last holder left on an agent, for somebody who got the NFT without `Sale.buy`; see `Sale.reset` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const reset: (options: Root.reset.Options) => Write.Write<void, reset.ErrorType> = Root.reset

/**
 * One thing that changes hands in an `Order`; see `Sale.OrderItem` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type OrderItem = Root.OrderItem

/**
 * What a seller signs, as Seaport 1.6 has it; see `Sale.Order` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Order = Root.Order

/**
 * An NFT for sale at a fixed price; see `Sale.Listing` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Listing = Root.Listing

/**
 * Why nobody can buy a listing; see `Sale.InactiveStatus` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type InactiveStatus = Root.InactiveStatus

/**
 * What `Orders.getTerms` is asked about; see `Sale.TermsRequest` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type TermsRequest = Root.TermsRequest

/**
 * What a market wants in the orders it takes; see `Sale.Terms` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Terms = Root.Terms

/**
 * A listing with its seller's signature; see `Sale.SignedListing` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type SignedListing = Root.SignedListing

/**
 * What `Orders.getSignature` is asked about; see `Sale.SignatureRequest` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type SignatureRequest = Root.SignatureRequest

/**
 * What a purchase needs from the market; see `Sale.Signature` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Signature = Root.Signature

/**
 * Where orders are kept, made of effects; see `Sale.Orders` in the Promise API.
 *
 * **Details**
 *
 * What it fails with is yours to choose, and reaches you as it is: `Sale.list` with an `Orders<ApiDown>` can fail with `ApiDown`.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Orders<out E = never> {
  readonly getTerms: (request: Root.TermsRequest) => Effect.Effect<Root.Terms, E>
  readonly publish: (listing: Root.SignedListing) => Effect.Effect<void, E>
  readonly find: (nft: Nft.Nft) => Effect.Effect<Root.Order | null, E>
  readonly getSignature: (request: Root.SignatureRequest) => Effect.Effect<Root.Signature, E>
}

/**
 * Types of `Sale.list`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace list {
  /**
   * What `Sale.list` fails with, besides the market's own errors; see `Sale.list.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.list.ErrorType
}

/**
 * Lists the NFT for sale at a fixed price, with its agent and its wallet; see `Sale.list` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const list: <E = never>(
  options: Omit<Root.list.Options, "orders"> & { readonly orders: Orders<E> }
) => Write.Write<Listing, E | list.ErrorType> = making.list

/**
 * Types of `Sale.getListing`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getListing {
  /**
   * What `Sale.getListing` fails with, besides the market's own errors; see `Sale.getListing.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.getListing.ErrorType
}

/**
 * Finds what the NFT can be bought for now, or `null` when it is not for sale; see `Sale.getListing` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getListing = <E = never>(
  options: Omit<Root.getListing.Parameters, "orders"> & { readonly orders: Orders<E> }
): Effect.Effect<Listing | null, E | getListing.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => listing.getListing(awakened, options))

/**
 * Types of `Sale.cancel`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace cancel {
  /**
   * What `Sale.cancel` fails with; see `Sale.cancel.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.cancel.ErrorType
}

/**
 * Cancels a listing, as its seller; see `Sale.cancel` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const cancel: (options: Root.cancel.Options) => Write.Write<void, cancel.ErrorType> = Root.cancel

/**
 * Types of `Sale.buy`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace buy {
  /**
   * What `Sale.buy` fails with, besides the market's own errors; see `Sale.buy.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.buy.ErrorType
}

/**
 * Buys an NFT, and with it its agent and all that is in its wallet; see `Sale.buy` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const buy: <E = never>(
  options: Omit<Root.buy.Options, "orders"> & { readonly orders: Orders<E> }
) => Write.Write<void, E | buy.ErrorType> = buying.buy
