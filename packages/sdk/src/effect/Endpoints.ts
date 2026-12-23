/**
 * Where an agent can be reached, with the client read from the `Awakened` service and failures in the error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"
import type * as Result from "effect/Result"

import type * as AgentFile from "../AgentFile.ts"
import * as Root from "../Endpoints.ts"
import type * as InputError from "../InputError.ts"
import * as checking from "../internal/endpoints/check.ts"
import * as reads from "../internal/endpoints/get.ts"
import { Awakened } from "./Awakened.ts"

/**
 * What answers at an endpoint; see `Endpoints.Kind` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Kind = Root.Kind

/**
 * An agent's endpoints; see `Endpoints.Endpoints` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Endpoints = Root.Endpoints

/**
 * One endpoint an agent publishes; see `Endpoints.Endpoint` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Endpoint = Root.Endpoint

/**
 * What an agent publishes about how to reach it; see `Endpoints.Published` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Published = Root.Published

/**
 * Writes endpoints as the `services` of an agent's file; see `Endpoints.toServices` in the Promise API.
 *
 * @stability unstable
 * @category encoding
 * @since 0.1.0
 */
export const toServices: (
  endpoints: Endpoints,
  options?: Root.toServices.Options
) => Result.Result<ReadonlyArray<AgentFile.Service>, InputError.InputError> = Root.toServices

/**
 * Writes endpoints as the `services` of an agent's file, throwing; see `Endpoints.toServicesUnsafe` in the Promise API.
 *
 * @stability unstable
 * @category encoding
 * @since 0.1.0
 */
export const toServicesUnsafe: (
  endpoints: Endpoints,
  options?: Root.toServices.Options
) => ReadonlyArray<AgentFile.Service> = Root.toServicesUnsafe

/**
 * Types of `Endpoints.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Endpoints.get` fails with; see `Endpoints.get.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Reads where an NFT's agent can be reached; see `Endpoints.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Published | null, get.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))

/**
 * Types of `Endpoints.check`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace check {
  /**
   * What `Endpoints.check` fails with; see `Endpoints.check.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.check.ErrorType
}

/**
 * Asks the domain of an endpoint whether it belongs to the agent; see `Endpoints.check` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const check = (
  options: Root.check.Parameters
): Effect.Effect<boolean | null, check.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => checking.check(awakened, options))
