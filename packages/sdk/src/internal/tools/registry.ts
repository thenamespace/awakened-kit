import * as Effect from "effect/Effect"
import { type Address, type Hash, isAddressEqual, maxUint256, zeroAddress } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as ConfigError from "../../ConfigError.ts"
import type * as InputError from "../../InputError.ts"
import * as ToolError from "../../ToolError.ts"
import type * as Tools from "../../Tools.ts"
import { toolPredicateAbi, toolRegistryAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { invalidArgument } from "../errors/invalidArgument.ts"
import { chainContext } from "../nft/reader.ts"
import { readContract } from "../rpc/readContract.ts"
import type { Reader } from "../rpc/reader.ts"

/**
 * Reads on one chain, and the tool registry there.
 *
 * @internal
 */
export interface RegistryContext {
  readonly reader: Reader
  readonly registry: Address
  /** OpenSea's rule for the holders of collections. */
  readonly holderPredicate: Address | undefined
}

/** @internal */
export const registryContext = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  { chainId = awakened.chain.id }: { readonly chainId?: number | undefined },
  where: AwakenedError.Context
): Effect.fn.Return<RegistryContext, ConfigError.ConfigError> {
  const { contracts, reader } = yield* Effect.fromResult(chainContext(awakened, chainId, where))
  const { toolHolderPredicate: holderPredicate, toolRegistry: registry } = contracts
  if (registry !== undefined) return { reader, registry, holderPredicate }

  return yield* new ConfigError.ConfigError({
    reason: new ConfigError.UnsupportedOnDeployment({ feature: "the ERC-8257 tool registry" }),
    ...reader.context
  })
})

const absent = ["ToolNotFound", "ToolIsDeregistered"]

/**
 * Turns the registry's answer for a tool it does not have into a `ToolError`.
 *
 * @internal
 */
export const orNotFound = <A>(
  { reader }: RegistryContext,
  toolId: bigint,
  read: Effect.Effect<A, ReadError>
): Effect.Effect<A, ReadError | ToolError.ToolError> =>
  Effect.catchReason(
    read,
    "ChainError",
    "ContractReverted",
    ({ errorName = "" }, error): Effect.Effect<never, ReadError | ToolError.ToolError> =>
      absent.includes(errorName)
        ? Effect.fail(
          new ToolError.ToolError({
            reason: new ToolError.ToolNotFound({
              toolId,
              detail: errorName === "ToolIsDeregistered" ? "its creator removed it" : undefined
            }),
            ...reader.context
          })
        )
        : Effect.fail(error)
  )

/** @internal */
export const requireToolId = (
  { reader }: RegistryContext,
  toolId: bigint
): Effect.Effect<void, InputError.InputError> =>
  toolId >= BigInt(0) && toolId <= maxUint256
    ? Effect.void
    : Effect.fail(invalidArgument("toolId", toolId, "it is a number the registry gave", reader.context))

/**
 * What the registry stores about a tool.
 *
 * @internal
 */
export interface Config {
  readonly creator: Address
  readonly url: string
  readonly hash: Hash
  readonly predicate: Address
}

/** @internal */
export const readConfig = Effect.fnUntraced(function*(
  context: RegistryContext,
  toolId: bigint
): Effect.fn.Return<Config, InputError.InputError | ReadError | ToolError.ToolError> {
  yield* requireToolId(context, toolId)
  const { accessPredicate, creator, manifestHash, metadataURI } = yield* orNotFound(
    context,
    toolId,
    readContract(context.reader, {
      address: context.registry,
      abi: toolRegistryAbi,
      functionName: "getToolConfig",
      args: [toolId]
    })
  )

  return { creator, url: metadataURI, hash: manifestHash, predicate: accessPredicate }
})

/** @internal */
export const readAccess = Effect.fnUntraced(function*(
  { holderPredicate, reader }: RegistryContext,
  toolId: bigint,
  predicate: Address
): Effect.fn.Return<Tools.Access, ReadError> {
  if (isAddressEqual(predicate, zeroAddress)) return "everyone"
  if (holderPredicate === undefined || !isAddressEqual(predicate, holderPredicate)) return { predicate }

  return {
    holdersOf: yield* readContract(reader, {
      address: holderPredicate,
      abi: toolPredicateAbi,
      functionName: "getCollections",
      args: [toolId]
    })
  }
})
