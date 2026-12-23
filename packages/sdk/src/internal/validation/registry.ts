import * as Effect from "effect/Effect"
import { type Address, isAddressEqual } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as ConfigError from "../../ConfigError.ts"
import type * as InputError from "../../InputError.ts"
import { validationAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { requireAddress } from "../errors/invalidArgument.ts"
import { type ChainContext, chainContext } from "../nft/reader.ts"
import { probeContract } from "../rpc/readContract.ts"

/**
 * Checks that `registry` is a validation registry for the agents the SDK knows.
 *
 * **Details**
 *
 * A registry holds agent IDs of one identity registry. The one on Ethereum was set up with the testnets', where the same ID
 * is another agent, so its answers would be about somebody else.
 *
 * @internal
 */
export const requireRegistry = Effect.fnUntraced(function*(
  { contracts, reader }: ChainContext,
  registry: Address
): Effect.fn.Return<void, InputError.InputError | ReadError> {
  yield* requireAddress("registry", registry, reader.context)
  const identityRegistry = yield* probeContract(reader, {
    address: registry,
    abi: validationAbi,
    functionName: "getIdentityRegistry"
  })
  if (identityRegistry !== undefined && isAddressEqual(identityRegistry, contracts.identityRegistry)) return

  return yield* new ConfigError.ConfigError({
    reason: identityRegistry === undefined
      ? new ConfigError.ContractNotDeployed({ address: registry, detail: "it is no ERC-8004 validation registry" })
      : new ConfigError.UnsupportedOnDeployment({
        feature: "this validation registry",
        detail: `it is for the agents of ${identityRegistry}, not of ${contracts.identityRegistry}`
      }),
    ...reader.context,
    contract: registry
  })
})

/**
 * `chainContext` with a checked registry, for a call that names no NFT.
 *
 * @internal
 */
export const registryContext = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  { chainId = awakened.chain.id, registry }: { readonly chainId?: number | undefined; readonly registry: Address },
  where: AwakenedError.Context
): Effect.fn.Return<ChainContext, InputError.InputError | ReadError> {
  const context = yield* Effect.fromResult(chainContext(awakened, chainId, where))
  yield* requireRegistry(context, registry)

  return context
})
