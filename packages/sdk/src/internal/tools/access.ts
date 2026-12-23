import * as Effect from "effect/Effect"
import { type Address, encodeFunctionData, erc20Abi, type Hex, zeroAddress } from "viem"

import * as ConfigError from "../../ConfigError.ts"
import type * as InputError from "../../InputError.ts"
import type * as Tools from "../../Tools.ts"
import type * as Write from "../../Write.ts"
import { toolPredicateAbi, toolRegistryAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { probeContract } from "../rpc/readContract.ts"
import { make as makeWrite } from "../write/write.ts"
import { oneStep, requireCreator, requirePredicate } from "./plan.ts"
import { type RegistryContext, registryContext } from "./registry.ts"

const maxCollections = 10

// Every collection has to answer how many NFTs somebody holds. The rule itself takes any contract, and lets nobody in for one
// that does not.
const requireCollections = Effect.fnUntraced(function*(
  { reader, registry }: RegistryContext,
  collections: ReadonlyArray<Address>
): Effect.fn.Return<void, InputError.InputError | ReadError> {
  const invalid = (input: unknown, detail: string) => invalidArgument("access.holdersOf", input, detail, reader.context)
  if (collections.length === 0 || collections.length > maxCollections) {
    return yield* invalid(collections, `it takes 1 to ${maxCollections} collections`)
  }
  yield* Effect.forEach(
    collections,
    Effect.fnUntraced(function*(address) {
      yield* requireAddress("access.holdersOf", address, reader.context)
      // Any account that is not the zero address will do: some collections refuse that one.
      const balance = yield* probeContract(reader, {
        address,
        // The function has one form in ERC-721 and ERC-20.
        abi: erc20Abi,
        functionName: "balanceOf",
        args: [registry]
      })
      if (balance === undefined) return yield* invalid(address, "it is no ERC-721 collection on this chain")
    }),
    { concurrency: "unbounded", discard: true }
  )
})

/** @internal */
export const setAccess = (options: Tools.setAccess.Options): Write.Write<void, Tools.setAccess.ErrorType> => {
  const operation = "Tools.setAccess"

  return makeWrite<void, Tools.setAccess.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const { access, toolId } = options
      const registry = yield* registryContext(awakened, options, { operation, account })
      yield* requireCreator(registry, toolId, sender)

      const setPredicate = (predicate: Address) => ({
        to: registry.registry,
        data: encodeFunctionData({
          abi: toolRegistryAbi,
          functionName: "setAccessPredicate",
          args: [toolId, predicate]
        })
      })
      const plan = (who: string, calls: ReadonlyArray<{ readonly to: Address; readonly data: Hex }>) =>
        oneStep({ operation, registry }, account, {
          id: "setToolAccess",
          description: `Let ${who} use tool ${toolId}`
        }, calls)

      if (access === "everyone") return plan("everyone", [setPredicate(zeroAddress)])
      if ("predicate" in access) {
        yield* requirePredicate(registry, "access.predicate", access.predicate)

        return plan(`whoever ${access.predicate} allows`, [setPredicate(access.predicate)])
      }

      const { holderPredicate } = registry
      if (holderPredicate === undefined) {
        return yield* new ConfigError.ConfigError({
          reason: new ConfigError.UnsupportedOnDeployment({ feature: "OpenSea's rule for holders of a collection" }),
          ...registry.reader.context
        })
      }
      yield* requireCollections(registry, access.holdersOf)

      // The list comes first: without one, the rule lets nobody in.
      return plan("the holders of its collections", [
        {
          to: holderPredicate,
          data: encodeFunctionData({
            abi: toolPredicateAbi,
            functionName: "setCollections",
            args: [toolId, access.holdersOf]
          })
        },
        setPredicate(holderPredicate)
      ])
    }),
    value: () => undefined
  })
}
