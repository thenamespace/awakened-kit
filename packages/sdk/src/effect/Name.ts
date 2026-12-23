/**
 * The agent's ENS name, with the client read from the `Awakened` service, issuers made of effects, and failures in the
 * error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import type * as AwakenedError from "../AwakenedError.ts"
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
 * An Awakened error it fails with, such as `NameError` (`LabelTaken`), stays. Any other becomes `IssuerFailed`.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Issuer {
  readonly find: (nft: Nft.Nft) => Effect.Effect<string | null, unknown>
  readonly check: (label: string) => Effect.Effect<Root.Availability, unknown>
  readonly issue: (request: Root.Request) => Effect.Effect<string, unknown>
}

/**
 * Reads the agent's name, or `null` when it has none; see `Name.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters & { readonly issuer?: Issuer | undefined }
): Effect.Effect<Root.Name | null, AwakenedError.AwakenedError, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))

/**
 * Asks the issuer whether a label is free; see `Name.check` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const check = (
  options: { readonly issuer: Issuer; readonly label: string }
): Effect.Effect<Root.Availability, AwakenedError.AwakenedError, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => internal.check(awakened, options))

/**
 * Asks the issuer to give the agent a name; see `Name.issue` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const issue = (
  options: Root.issue.Parameters & { readonly issuer: Issuer }
): Effect.Effect<Root.Name, AwakenedError.AwakenedError, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => issuing.issue(awakened, options))

/**
 * Gives the agent an ENS name its holder already has; see `Name.set` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const set: (options: Root.set.Options) => Write.Write<void, AwakenedError.AwakenedError> = Root.set

/**
 * The records that belong on the agent's name; see `Name.getRecords` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getRecords = (
  options: Root.getRecords.Parameters
): Effect.Effect<Root.Records, AwakenedError.AwakenedError, Awakened> =>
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
): Effect.Effect<Root.CheckedRequest, AwakenedError.AwakenedError, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => requests.checkRequest(awakened, options))
