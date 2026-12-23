import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"
import { type Address, type Hex, isHash, zeroHash } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as Validation from "../../Validation.ts"
import { validationAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { findAgent } from "../identity/find.ts"
import { nftContext } from "../nft/reader.ts"
import { readContract, readContractOrUndefined } from "../rpc/readContract.ts"
import type { Reader } from "../rpc/reader.ts"
import { registryContext, requireRegistry } from "./registry.ts"

/**
 * A validation, or `undefined` for a request nobody made: the registry reverts for one.
 *
 * @internal
 */
export const readValidation = (
  reader: Reader,
  registry: Address,
  requestHash: Hex
): Effect.Effect<Validation.Validation | undefined, ReadError> =>
  Effect.map(
    readContractOrUndefined(reader, {
      address: registry,
      abi: validationAbi,
      functionName: "getValidationStatus",
      args: [requestHash]
    }),
    (status) => {
      if (status === undefined) return undefined
      const [validator, agentId, response, responseHash, tag, updatedAt] = status
      // The registry knows whether somebody answered, and does not say. An open request has none of these.
      const isOpen = response === 0 && responseHash === zeroHash && tag === ""

      return {
        requestHash,
        agentId,
        validator,
        score: isOpen ? null : response,
        hash: responseHash === zeroHash ? null : responseHash,
        tag: tag === "" ? null : tag,
        date: new Date(Number(updatedAt) * 1000)
      }
    }
  )

/** @internal */
export const list = Effect.fn("Validation.list")(function*(
  awakened: Awakened.Awakened,
  options: Validation.list.Parameters
): Effect.fn.Return<ReadonlyArray<Validation.Validation>, Validation.list.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation: "Validation.list" })
  const { reader } = context
  const { registry } = options
  yield* requireRegistry(context, registry)
  const agent = yield* findAgent(context, options.agentId)
  if (agent === undefined) return []

  const requests = yield* readContract(reader, {
    address: registry,
    abi: validationAbi,
    functionName: "getAgentValidations",
    args: [agent.agentId]
  })

  return Arr.filter(
    yield* Effect.forEach(requests, (requestHash) => readValidation(reader, registry, requestHash), {
      concurrency: "unbounded"
    }),
    Predicate.isNotUndefined
  )
})

/** @internal */
export const get = Effect.fn("Validation.get")(function*(
  awakened: Awakened.Awakened,
  options: Validation.get.Parameters
): Effect.fn.Return<Validation.Validation | null, Validation.get.ErrorType> {
  const { registry, requestHash } = options
  const { reader } = yield* registryContext(awakened, options, { operation: "Validation.get" })
  if (!isHash(requestHash)) {
    return yield* invalidArgument("requestHash", requestHash, "it is 32 bytes", reader.context)
  }

  return (yield* readValidation(reader, registry, requestHash)) ?? null
})

/** @internal */
export const getSummary = Effect.fn("Validation.getSummary")(function*(
  awakened: Awakened.Awakened,
  options: Validation.getSummary.Parameters
): Effect.fn.Return<Validation.Summary, Validation.getSummary.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation: "Validation.getSummary" })
  const { reader } = context
  const { registry, tag = "", validators } = options
  yield* Effect.forEach(validators ?? [], (validator) => requireAddress("validators", validator, reader.context))
  yield* requireRegistry(context, registry)
  const agent = yield* findAgent(context, options.agentId)
  // The contract counts every validator for an empty list.
  if (agent === undefined || validators?.length === 0) return { count: 0, average: null }

  const [count, average] = yield* readContract(reader, {
    address: registry,
    abi: validationAbi,
    functionName: "getSummary",
    args: [agent.agentId, validators ?? [], tag]
  })

  return { count: Number(count), average: count === BigInt(0) ? null : average }
})
