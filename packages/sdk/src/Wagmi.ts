/**
 * The Awakened client of a wagmi app: reads go through wagmi's clients, and writes use the wallet wagmi has
 * connected. Kept out of the barrel, so apps without wagmi never load it: import `@awakened-fun/sdk/Wagmi`.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Result from "effect/Result"
import type { getPublicClient } from "wagmi/actions"

import type * as Awakened from "./Awakened.ts"
import type * as ConfigError from "./ConfigError.ts"
import * as internal from "./internal/awakened/wagmi.ts"

/**
 * A wagmi config, the value `createConfig` returns. Taken from `wagmi/actions`, so the declarations the SDK ships never
 * load wagmi's React and TanStack Query types.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Config = Parameters<typeof getPublicClient>[0]

/**
 * Makes an Awakened client from a wagmi config: reads use wagmi's client of each chain, and writes use the wallet
 * connected when they run.
 *
 * **When to use**
 *
 * Use when the app has a wagmi config (RainbowKit, ConnectKit, Dynamic, Privy, Reown AppKit), instead of passing viem
 * clients to `Awakened.make`.
 *
 * **Details**
 *
 * - Needs wagmi 3. With wagmi 2, pass its viem clients to `Awakened.fromViem`.
 * - The main chain is `chainId`, else Ethereum when the config has it, else the first configured chain with a
 *   deployment. Every chain of the config is read through wagmi's client for it; `transports` adds or overrides.
 * - The wallet is looked up on every write, so account and connector changes are followed. With no wallet connected,
 *   writes fail with `WalletError`: `AccountNotFound` when the write needs an account, else `WalletNotConfigured`.
 * - `Awakened.cacheKey` reads the connected account on each call, so caches keyed by it follow account switches.
 * - A wallet on another chain is asked to switch through wagmi first. Writes on a chain the config does not have
 *   fail with `ConfigError` (`ChainNotConfigured`) before the wallet is asked.
 *
 * **Gotchas**
 *
 * - Throws `ConfigError` (`UnknownChain`) when no main chain can be chosen, or the config has no transport for it.
 * - Throws `ConfigError` (`InvalidDeployment`) as `Awakened.make` does.
 *
 * **Example** (A client for a wagmi app)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import * as Wagmi from "@awakened-fun/sdk/Wagmi"
 *
 * const awakened = Wagmi.fromConfig(wagmiConfig)
 * await Write.send(awakened, Write.fromCalls({ calls: [{ to, data }] }))
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export function fromConfig(config: Config, options?: fromConfig.Options): Awakened.Awakened {
  return Result.getOrThrow(internal.fromConfig(config, options))
}

/**
 * Types of `Wagmi.fromConfig`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace fromConfig {
  /**
   * Options for `Wagmi.fromConfig`: those of `Awakened.make`, with the chain and the wallet taken from wagmi.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Omit<Awakened.Awakened.Options, "chain" | "wallet"> {
    /**
     * The main chain.
     *
     * @default Ethereum when configured, else the first configured chain with a deployment
     */
    readonly chainId?: number | undefined
  }

  /**
   * What `Wagmi.fromConfig` throws.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type ErrorType = ConfigError.ConfigError
}
