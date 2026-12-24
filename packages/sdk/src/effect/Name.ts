/**
 * The agent's ENS name, with the client read from the `Awakened` service, issuers made of effects, and failures in the
 * error channel.
 *
 * @stability stable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as internal from "../internal/name/check.ts"
import * as reads from "../internal/name/get.ts"
import * as issuing from "../internal/name/issue.ts"
import * as belonging from "../internal/name/records.ts"
import * as requests from "../internal/name/request.ts"
import * as Root from "../Name.ts"
import type * as Nft from "../Nft.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * An agent's name; see `Name.Name` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Name = Root.Name

/**
 * Whether a label can be issued; see `Name.Availability` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Availability = Root.Availability

/**
 * The ENS records that belong on an agent's name; see `Name.Records` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Records = Root.Records

/**
 * What an app can add to a name's records; see `Name.Additions` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Additions = Root.Additions

/**
 * What an issuer gets when it should issue a name; see `Name.Request` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Request = Root.Request

/**
 * A request `Name.checkRequest` found good; see `Name.CheckedRequest` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type CheckedRequest = Root.CheckedRequest

/**
 * Your own API for names, made of effects; see `Name.Issuer` in the Promise API.
 *
 * **Details**
 *
 * What it fails with is yours to choose, and reaches you as it is: `Name.issue` with an `Issuer<ApiDown>` can fail with
 * `ApiDown`. Use `NameError` (`LabelTaken`) for a label somebody has, as every app understands it.
 *
 * **Example** (An issuer with an error of its own)
 *
 * ```ts import.meta.vitest
 * import { Name } from "@awakened-fun/sdk/effect"
 * import { Data, Effect } from "effect"
 *
 * class ApiDown extends Data.TaggedError("ApiDown") {}
 *
 * const issuer: Name.Issuer<ApiDown> = {
 *   parent: "example.eth",
 *   find: () => Effect.succeed(null),
 *   check: () => Effect.fail(new ApiDown()),
 *   issue: ({ label }) => Effect.succeed(`${label}.example.eth`)
 * }
 *
 * Effect.runSync(Effect.flip(issuer.check("momo")))._tag // => "ApiDown"
 * ```
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Issuer<out E = never> {
  readonly parent: string
  readonly find: (nft: Nft.Nft) => Effect.Effect<string | null, E>
  readonly check: (label: string) => Effect.Effect<Root.Availability, E>
  readonly issue: (request: Root.Request) => Effect.Effect<string, E>
}

/**
 * Types of `Name.get`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Name.get` fails with, besides the issuer's own errors.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Reads the agent's name, or `null` when it has none; see `Name.get` in the Promise API.
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const get = <E = never>(
  options: Root.get.Parameters & { readonly issuer?: Issuer<E> | undefined }
): Effect.Effect<Root.Name | null, E | get.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))

/**
 * Types of `Name.check`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace check {
  /**
   * What `Name.check` fails with, besides the issuer's own errors.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.check.ErrorType
}

/**
 * Asks the issuer whether a label is free; see `Name.check` in the Promise API.
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const check = <E>(
  options: { readonly issuer: Issuer<E>; readonly label: string }
): Effect.Effect<Root.Availability, E | check.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => internal.check(awakened, options))

/**
 * Types of `Name.issue`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace issue {
  /**
   * What `Name.issue` fails with, besides the issuer's own errors.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.issue.ErrorType
}

/**
 * Asks the issuer to give the agent a name; see `Name.issue` in the Promise API.
 *
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const issue = <E>(
  options: Root.issue.Parameters & { readonly issuer: Issuer<E> }
): Effect.Effect<Root.Name, E | issue.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => issuing.issue(awakened, options))

/**
 * Types of `Name.set`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace set {
  /**
   * What `Name.set` fails with; see `Name.set.ErrorType` in the Promise API.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.set.ErrorType
}

/**
 * Gives the agent an ENS name its holder already has; see `Name.set` in the Promise API.
 *
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const set: (options: Root.set.Options) => Write.Write<void, set.ErrorType> = Root.set

/**
 * Types of `Name.getRecords`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace getRecords {
  /**
   * What `Name.getRecords` fails with; see `Name.getRecords.ErrorType` in the Promise API.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.getRecords.ErrorType
}

/**
 * The records that belong on the agent's name; see `Name.getRecords` in the Promise API.
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const getRecords = (
  options: Root.getRecords.Parameters
): Effect.Effect<Root.Records, getRecords.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => belonging.getRecords(awakened, options))

/**
 * Types of `Name.checkRequest`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace checkRequest {
  /**
   * What `Name.checkRequest` fails with; see `Name.checkRequest.ErrorType` in the Promise API.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.checkRequest.ErrorType
}

/**
 * Checks a name request on the issuer's server; see `Name.checkRequest` in the Promise API.
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const checkRequest = (
  options: Root.checkRequest.Parameters
): Effect.Effect<Root.CheckedRequest, checkRequest.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => requests.checkRequest(awakened, options))
