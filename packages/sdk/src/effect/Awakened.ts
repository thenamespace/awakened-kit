/**
 * The Awakened client as an Effect service: the same client as the Promise API, provided once to every function.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import * as Root from "../Awakened.ts"
import type * as ConfigError from "../ConfigError.ts"
import * as internal from "../internal/awakened/awakened.ts"

/**
 * A viem client the SDK reads with; see `ViemClient` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type ViemClient = Root.ViemClient

/**
 * A viem client as the SDK's options take it; see `ViemClientLike` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type ViemClientLike = Root.ViemClientLike

/**
 * Checks whether a value is an Awakened client.
 *
 * @stability unstable
 * @category guards
 * @since 0.1.0
 */
export const isAwakened: (u: unknown) => u is Root.Awakened = Root.isAwakened

/**
 * A key that changes when the client's chain or signer account does; see `Awakened.cacheKey` in the Promise
 * API.
 *
 * @stability unstable
 * @category getters
 * @since 0.1.0
 */
export const cacheKey: (awakened: Root.Awakened) => string = Root.cacheKey

/**
 * The version of `@awakened-fun/sdk` that is running.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const version: string = Root.version

/**
 * The client every Effect function reads: the service identifier, whose value is an `Awakened` from the Promise API.
 *
 * **Details**
 *
 * Provide it with `Awakened.layer`, `Awakened.layerViem`, or `Layer.succeed(Awakened.Awakened, awakened)` for a client you
 * already made.
 *
 * **Example** (Providing the client)
 *
 * ```ts import.meta.vitest
 * import { Effect } from "effect"
 * import { Awakened } from "@awakened-fun/sdk/effect"
 * import { mainnet } from "viem/chains"
 *
 * const program = Effect.gen(function*() {
 *   const awakened = yield* Awakened.Awakened
 *
 *   return awakened.chain.id
 * })
 *
 * Effect.runSync(program.pipe(Effect.provide(Awakened.layer({ chain: mainnet })))) // => 1
 * ```
 *
 * @stability unstable
 * @category services
 * @since 0.1.0
 */
export class Awakened extends Context.Service<Awakened, Root.Awakened>()("@awakened-fun/sdk/Awakened") {}

/**
 * Makes an Awakened client; see `Awakened.make` in the Promise API.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const make = (options: Root.Awakened.Options): Effect.Effect<Root.Awakened, ConfigError.ConfigError> =>
  Effect.suspend(() => Effect.fromResult(internal.make(options)))

/**
 * Makes an Awakened client that reads, and signs when it has an account, through an existing viem client; see
 * `Awakened.fromViem` in the Promise API.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const fromViem = (
  client: Root.ViemClientLike,
  options?: Root.fromViem.Options
): Effect.Effect<Root.Awakened, ConfigError.ConfigError> =>
  Effect.suspend(() => Effect.fromResult(internal.fromViem(client, options)))

/**
 * A layer that makes the client with `make`.
 *
 * @stability unstable
 * @category layers
 * @since 0.1.0
 */
export const layer = (options: Root.Awakened.Options): Layer.Layer<Awakened, ConfigError.ConfigError> =>
  Layer.effect(Awakened, make(options))

/**
 * A layer that makes the client with `fromViem`.
 *
 * @stability unstable
 * @category layers
 * @since 0.1.0
 */
export const layerViem = (
  client: Root.ViemClientLike,
  options?: Root.fromViem.Options
): Layer.Layer<Awakened, ConfigError.ConfigError> => Layer.effect(Awakened, fromViem(client, options))

/**
 * The viem client the provided client reads a chain with, the main chain's by default; see
 * `Awakened.viemClient` in the Promise API.
 *
 * @stability unstable
 * @category getters
 * @since 0.1.0
 */
export const viemClient = (
  options?: Root.viemClient.Options
): Effect.Effect<Root.ViemClient, ConfigError.ConfigError, Awakened> =>
  Effect.flatMap(
    Awakened,
    (awakened) => Effect.fromResult(internal.clientOf(awakened, options?.chainId ?? awakened.chain.id))
  )
