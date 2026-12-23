/**
 * Everything about an NFT's agent in one call, with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import type * as Root from "../Agent.ts"
import type * as AwakenedError from "../AwakenedError.ts"
import * as internal from "../internal/agent/get.ts"
import { Awakened } from "./Awakened.ts"

/**
 * An NFT and its agent; see `Agent.Agent` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Agent = Root.Agent

/**
 * Reads an NFT and its agent; see `Agent.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Root.Agent, AwakenedError.AwakenedError, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => internal.get(awakened, options))

/**
 * Reads a list of NFTs and their agents, each with its answer or its error; see `Agent.getMany` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getMany = (
  options: Root.getMany.Parameters
): Effect.Effect<ReadonlyArray<Root.Agent | AwakenedError.AwakenedError>, never, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => internal.getMany(awakened, options))
