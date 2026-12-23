/**
 * The agent's ENS name, with the client read from the `Awakened` service, issuers made of effects, and failures in the
 * error channel.
 *
 * @stability unstable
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
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Name = Root.Name

/**
 * Whether a label can be issued; see `Name.Availability` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Availability = Root.Availability

/**
 * The ENS records that belong on an agent's name; see `Name.Records` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Records = Root.Records

/**
 * What an issuer gets when it should issue a name; see `Name.Request` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Request = Root.Request

/**
 * A request `Name.checkRequest` found good; see `Name.CheckedRequest` in the Promise API.
 *
 * @stability unstable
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
 * import { Name } from "@awakened/sdk/effect"
 * import { Data, Effect } from "effect"
 *
 * class ApiDown extends Data.TaggedError("ApiDown") {}
 *
 * const issuer: Name.Issuer<ApiDown> = {
 *   find: () => Effect.succeed(null),
 *   check: () => Effect.fail(new ApiDown()),
 *   issue: ({ label }) => Effect.succeed(`${label}.example.eth`)
 * }
 *
 * Effect.runSync(Effect.flip(issuer.check("momo")))._tag // => "ApiDown"
 * ```
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Issuer<out E = never> {
  readonly find: (nft: Nft.Nft) => Effect.Effect<string | null, E>
  readonly check: (label: string) => Effect.Effect<Root.Availability, E>
  readonly issue: (request: Root.Request) => Effect.Effect<string, E>
}

/**
 * Reads the agent's name, or `null` when it has none; see `Name.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = <E = never>(
  options: Root.get.Parameters & { readonly issuer?: Issuer<E> | undefined }
): Effect.Effect<Root.Name | null, E | Root.get.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))

/**
 * Asks the issuer whether a label is free; see `Name.check` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const check = <E>(
  options: { readonly issuer: Issuer<E>; readonly label: string }
): Effect.Effect<Root.Availability, E | Root.check.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => internal.check(awakened, options))

/**
 * Asks the issuer to give the agent a name; see `Name.issue` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const issue = <E>(
  options: Root.issue.Parameters & { readonly issuer: Issuer<E> }
): Effect.Effect<Root.Name, E | Root.issue.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => issuing.issue(awakened, options))

/**
 * Gives the agent an ENS name its holder already has; see `Name.set` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const set: (options: Root.set.Options) => Write.Write<void, Root.set.ErrorType> = Root.set

/**
 * The records that belong on the agent's name; see `Name.getRecords` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getRecords = (
  options: Root.getRecords.Parameters
): Effect.Effect<Root.Records, Root.getRecords.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => belonging.getRecords(awakened, options))

/**
 * Checks a name request on the issuer's server; see `Name.checkRequest` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const checkRequest = (
  options: Root.checkRequest.Parameters
): Effect.Effect<Root.CheckedRequest, Root.checkRequest.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => requests.checkRequest(awakened, options))
