import * as Effect from "effect/Effect"
import { type Address, encodeFunctionData, isAddressEqual, isHash } from "viem"

import type * as Validation from "../../Validation.ts"
import type * as Write from "../../Write.ts"
import { validationAbi } from "../abis.ts"
import { invalidArgument, requireHash } from "../errors/invalidArgument.ts"
import { make as makePlan } from "../plan/plan.ts"
import { make as makeWrite } from "../write/write.ts"
import { readValidation } from "./read.ts"
import { registryContext } from "./registry.ts"

const maxScore = 100

/** @internal */
export const respond = (options: Validation.respond.Options): Write.Write<void, Validation.respond.ErrorType> => {
  const operation = "Validation.respond"

  return makeWrite<void, Validation.respond.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const { registry, requestHash, score, tag = "", url = "" } = options
      const { reader } = yield* registryContext(awakened, options, { operation, account })
      const { chainId, context } = reader
      if (!isHash(requestHash)) return yield* invalidArgument("requestHash", requestHash, "it is 32 bytes", context)
      if (!Number.isInteger(score) || score < 0 || score > maxScore) {
        return yield* invalidArgument("score", score, `it is a whole number from 0 to ${maxScore}`, context)
      }
      const hash = yield* requireHash("hash", options.hash, context)
      const validation = yield* readValidation(reader, registry, requestHash)
      if (validation === undefined) {
        return yield* invalidArgument("requestHash", requestHash, "nobody asked for this validation", context)
      }
      const from: Address | undefined = yield* sender(chainId)
      if (from !== undefined && !isAddressEqual(from, validation.validator)) {
        return yield* invalidArgument(
          "requestHash",
          requestHash,
          `only ${validation.validator} can answer it, not ${from}`,
          context
        )
      }

      return makePlan({
        operation,
        chainId,
        account,
        steps: [{
          id: "answerValidation",
          description: `Give agent ${validation.agentId} ${score} of ${maxScore}`,
          calls: [{
            to: registry,
            data: encodeFunctionData({
              abi: validationAbi,
              functionName: "validationResponse",
              args: [requestHash, score, url, hash, tag]
            }),
            value: BigInt(0)
          }]
        }]
      })
    }),
    value: () => undefined
  })
}
