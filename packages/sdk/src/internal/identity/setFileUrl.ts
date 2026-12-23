import * as Effect from "effect/Effect"
import { encodeFunctionData } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Identity from "../../Identity.ts"
import type * as Write from "../../Write.ts"
import { adapterAbi } from "../abis.ts"
import { make as makePlan } from "../plan/plan.ts"
import { make as makeWrite } from "../write/write.ts"
import { explainGuess, planAgent } from "./planAgent.ts"
import { fileWarnings } from "./register.ts"

const operation = "Identity.setFileUrl"

/** @internal */
export const setFileUrl = (
  options: Identity.setFileUrl.Options
): Write.Write<void, AwakenedError.AwakenedError> =>
  makeWrite<void, AwakenedError.AwakenedError>({
    operation,
    options,
    explain: [explainGuess],
    plan: Effect.fnUntraced(function*(planContext) {
      const { agentId, context } = yield* planAgent(planContext, options, operation)

      return makePlan({
        operation,
        chainId: context.nft.chainId,
        account: planContext.account,
        steps: [{
          id: "setFileUrl",
          description: `Set the file of agent ${agentId}`,
          calls: [{
            to: context.contracts.adapter,
            data: encodeFunctionData({
              abi: adapterAbi,
              functionName: "setAgentURI",
              args: [agentId, options.fileUrl]
            }),
            value: BigInt(0)
          }]
        }],
        warnings: fileWarnings(options.fileUrl)
      })
    }),
    value: () => undefined
  })
