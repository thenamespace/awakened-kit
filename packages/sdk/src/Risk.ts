/**
 * How risky a provider says an agent is (ERC-8126).
 *
 * **When to use**
 *
 * Use to warn somebody before they deal with an agent, with a provider you chose and trust.
 *
 * **Details**
 *
 * It has an import of its own, `@awakened-fun/sdk/Risk`, because ERC-8126 is new and most apps have no provider. The SDK knows
 * none and recommends none.
 *
 * **Gotchas**
 *
 * - **0 is the safest and 100 the worst**, the other way round than a rating. Show `tier`, and nobody mixes them up.
 * - `null` means that there is no score. It does not mean that there is no risk.
 *
 * @stability experimental
 * @since 0.1.0
 */
import type { Address } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import * as internal from "./internal/risk/score.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"

/**
 * What a provider says about an agent.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Score {
  /** From 0, the safest, to 100. */
  readonly value: number
  /** ERC-8126's word for it: up to 20, 40, 60, 80 and 100. */
  readonly tier: "low" | "moderate" | "elevated" | "high" | "critical"
}

/**
 * Types of `Risk.getScore`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace getScore {
  /**
   * What `Risk.getScore` reads.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    /** The provider's contract, on the NFT's chain. */
    readonly provider: Address
    /**
     * The agent to read about.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * Options for `Risk.getScore`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Risk.getScore` fails with.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | IndexerError.IndexerError
    | InputError.InputError
}

/**
 * Reads the newest risk score of an agent, or `null` when the provider has none.
 *
 * **Details**
 *
 * It calls `getLatestRiskScore` on the provider's contract (ERC-8126). A provider that reverts has no score, and an NFT without
 * an agent has none either.
 *
 * **Example** (Warning before a payment)
 *
 * ```ts
 * import * as Risk from "@awakened-fun/sdk/Risk"
 *
 * const score = await Risk.getScore(awakened, { nft, provider })
 * const isRisky = score?.tier === "high" || score?.tier === "critical"
 * ```
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const getScore = (awakened: Awakened.Awakened, options: getScore.Options): Promise<Score | null> =>
  run(internal.getScore(awakened, options), options)
