import * as Effect from "effect/Effect"
import { encodeFunctionData } from "viem"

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
): Write.Write<void, Identity.setFileUrl.ErrorType> =>
  makeWrite<void, Identity.setFileUrl.ErrorType>({
    operation,
    options,
    explain: [explainGuess],
    plan: Effect.fnUntraced(function*(planContext) {
      const { agentId, context, preconditions } = yield* planAgent(planContext, options, operation)

      return makePlan({
        operation,
        chainId: context.nft.chainId,
        account: planContext.account,
        steps: [{
          id: "setFileUrl",
          description: `Set the file of agent ${agentId}`,
          preconditions,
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
