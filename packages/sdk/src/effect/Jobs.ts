/**
 * Work for money that waits in escrow (ERC-8183), with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability experimental
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as making from "../internal/jobs/create.ts"
import * as Root from "../Jobs.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * Where a job is; see `Jobs.Status` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Status = Root.Status

/**
 * The people of a job; see `Jobs.Role` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Role = Root.Role

/**
 * What a job costs, for all of it; see `Jobs.Price` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Price = Root.Price

/**
 * A job, as the contract has it; see `Jobs.Job` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Job = Root.Job

/**
 * A job that was just created; see `Jobs.Created` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Created = Root.Created

/**
 * The job a write is about; see `Jobs.Action` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Action = Root.Action

/**
 * Types of `Jobs.create`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace create {
  /**
   * What `Jobs.create` fails with; see `Jobs.create.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.create.ErrorType
}

/**
 * Creates a job, with the sender as its client; see `Jobs.create` in the Promise API.
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const create: (options: Root.create.Options) => Write.Write<Created, create.ErrorType> = Root.create

/**
 * Types of `Jobs.setProvider`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace setProvider {
  /**
   * What `Jobs.setProvider` fails with; see `Jobs.setProvider.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.setProvider.ErrorType
}

/**
 * Chooses who does the work, as the client of a job that has nobody yet; see `Jobs.setProvider` in the Promise API.
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const setProvider: (options: Root.setProvider.Options) => Write.Write<void, setProvider.ErrorType> =
  Root.setProvider

/**
 * Types of `Jobs.setPrice`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace setPrice {
  /**
   * What `Jobs.setPrice` fails with; see `Jobs.setPrice.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.setPrice.ErrorType
}

/**
 * Names the price of a job, as its provider; see `Jobs.setPrice` in the Promise API.
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const setPrice: (options: Root.setPrice.Options) => Write.Write<void, setPrice.ErrorType> = Root.setPrice

/**
 * Types of `Jobs.fund`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace fund {
  /**
   * What `Jobs.fund` fails with; see `Jobs.fund.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.fund.ErrorType
}

/**
 * Pays the price into the contract, as the client; see `Jobs.fund` in the Promise API.
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const fund: (options: Root.fund.Options) => Write.Write<void, fund.ErrorType> = Root.fund

/**
 * Types of `Jobs.submit`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace submit {
  /**
   * What `Jobs.submit` fails with; see `Jobs.submit.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.submit.ErrorType
}

/**
 * Hands in the work, as the provider, before the time is over; see `Jobs.submit` in the Promise API.
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const submit: (options: Root.submit.Options) => Write.Write<void, submit.ErrorType> = Root.submit

/**
 * Types of `Jobs.complete`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace complete {
  /**
   * What `Jobs.complete` fails with; see `Jobs.complete.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.complete.ErrorType
}

/**
 * Accepts the work, as the evaluator; see `Jobs.complete` in the Promise API.
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const complete: (options: Root.complete.Options) => Write.Write<void, complete.ErrorType> = Root.complete

/**
 * Types of `Jobs.reject`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace reject {
  /**
   * What `Jobs.reject` fails with; see `Jobs.reject.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.reject.ErrorType
}

/**
 * Ends a job without payment, and gives the client what they paid; see `Jobs.reject` in the Promise API.
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const reject: (options: Root.reject.Options) => Write.Write<void, reject.ErrorType> = Root.reject

/**
 * Types of `Jobs.refund`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace refund {
  /**
   * What `Jobs.refund` fails with; see `Jobs.refund.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.refund.ErrorType
}

/**
 * Gives the client the money back when the time is over; see `Jobs.refund` in the Promise API.
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const refund: (options: Root.refund.Options) => Write.Write<void, refund.ErrorType> = Root.refund

/**
 * Types of `Jobs.get`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Jobs.get` fails with; see `Jobs.get.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Reads a job; see `Jobs.get` in the Promise API.
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Job, get.ErrorType, Awakened> => Effect.flatMap(Awakened, (awakened) => making.get(awakened, options))
