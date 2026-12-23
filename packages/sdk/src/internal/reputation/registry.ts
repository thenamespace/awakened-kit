import * as Effect from "effect/Effect"
import type { Address } from "viem"

import * as ConfigError from "../../ConfigError.ts"
import type { ChainContext } from "../nft/reader.ts"

/**
 * The chain's ERC-8004 reputation registry. A deployment of an app's own can have none.
 *
 * @internal
 */
export const reputationRegistry = (
  { contracts, reader }: ChainContext
): Effect.Effect<Address, ConfigError.ConfigError> =>
  contracts.reputationRegistry === undefined
    ? Effect.fail(
      new ConfigError.ConfigError({
        reason: new ConfigError.UnsupportedOnDeployment({ feature: "the ERC-8004 reputation registry" }),
        ...reader.context
      })
    )
    : Effect.succeed(contracts.reputationRegistry)
