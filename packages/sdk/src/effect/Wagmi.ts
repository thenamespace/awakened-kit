/**
 * The Awakened client of a wagmi app as an Effect service. Kept out of the barrel, so apps without wagmi never load
 * it: import `@awakened-fun/sdk/effect/Wagmi`.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type * as Root from "../Awakened.ts"
import type * as ConfigError from "../ConfigError.ts"
import * as internal from "../internal/awakened/wagmi.ts"
import type * as RootWagmi from "../Wagmi.ts"
import { Awakened } from "./Awakened.ts"

/**
 * A wagmi config, the value `createConfig` returns; see `Wagmi.Config` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Config = RootWagmi.Config

/**
 * Makes an Awakened client from a wagmi config; see `Wagmi.fromConfig` in the Promise API.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const fromConfig = (
  config: Config,
  options?: RootWagmi.fromConfig.Options
): Effect.Effect<Root.Awakened, ConfigError.ConfigError> =>
  Effect.suspend(() => Effect.fromResult(internal.fromConfig(config, options)))

/**
 * A layer that makes the client with `fromConfig`.
 *
 * **Example** (Providing a wagmi app's client)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk/effect"
 * import * as Wagmi from "@awakened-fun/sdk/effect/Wagmi"
 * import { Effect } from "effect"
 *
 * const sent = Write.send(Write.fromCalls({ calls: [{ to, data }] })).pipe(Effect.provide(Wagmi.layer(wagmiConfig)))
 * ```
 *
 * @stability unstable
 * @category layers
 * @since 0.1.0
 */
export const layer = (
  config: Config,
  options?: RootWagmi.fromConfig.Options
): Layer.Layer<Awakened, ConfigError.ConfigError> => Layer.effect(Awakened, fromConfig(config, options))
