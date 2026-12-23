import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import { type Address, type Hex, isAddressEqual } from "viem"

import type * as InputError from "../../InputError.ts"
import type * as Plan from "../../Plan.ts"
import * as ToolError from "../../ToolError.ts"
import { toolPredicateAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { make as makePlan } from "../plan/plan.ts"
import { probeContract } from "../rpc/readContract.ts"
import type { PlanContext } from "../write/write.ts"
import { readConfig, type RegistryContext } from "./registry.ts"

/**
 * A plan of one step.
 *
 * @internal
 */
export const oneStep = (
  { operation, registry }: { readonly operation: string; readonly registry: RegistryContext },
  account: Address | undefined,
  step: { readonly id: string; readonly description: string },
  calls: ReadonlyArray<{ readonly to: Address; readonly data: Hex }>
): Plan.Plan =>
  makePlan({
    operation,
    chainId: registry.reader.chainId,
    account,
    steps: [{ ...step, calls: Arr.map(calls, (call) => ({ ...call, value: BigInt(0) })) }]
  })

/**
 * Checks that a tool's rule is one. The registry takes any address, and then nobody could use the tool.
 *
 * @internal
 */
export const requirePredicate = Effect.fnUntraced(function*(
  { reader }: RegistryContext,
  argument: string,
  predicate: Address
): Effect.fn.Return<void, InputError.InputError | ReadError> {
  yield* requireAddress(argument, predicate, reader.context)
  const name = yield* probeContract(reader, { address: predicate, abi: toolPredicateAbi, functionName: "name" })
  if (name === undefined) {
    return yield* invalidArgument(argument, predicate, "it is no ERC-8257 access predicate", reader.context)
  }
})

/**
 * The tool as the registry has it, once the sender is known to be its creator.
 *
 * @internal
 */
export const requireCreator = Effect.fnUntraced(function*(
  context: RegistryContext,
  toolId: bigint,
  sender: PlanContext["sender"]
) {
  const { reader } = context
  const config = yield* readConfig(context, toolId)
  const from = yield* sender(reader.chainId)
  if (from === undefined || isAddressEqual(from, config.creator)) return config

  return yield* new ToolError.ToolError({
    reason: new ToolError.NotToolCreator({ toolId, creator: config.creator, sender: from }),
    ...reader.context
  })
})
