import * as Effect from "effect/Effect"
import { encodeFunctionData } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Payments from "../../Payments.ts"
import type * as Write from "../../Write.ts"
import { adapterAbi } from "../abis.ts"
import { explainGuess, planAgent } from "../identity/planAgent.ts"
import { make as makePlan } from "../plan/plan.ts"
import { make as makeWrite } from "../write/write.ts"

const operation = "Payments.clear"

/** @internal */
export const clear = (options: Payments.clear.Options): Write.Write<void, AwakenedError.AwakenedError> =>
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
          id: "clearPaymentAddress",
          description: `Stop the payments of agent ${agentId}`,
          calls: [{
            to: context.contracts.adapter,
            data: encodeFunctionData({ abi: adapterAbi, functionName: "unsetAgentWallet", args: [agentId] }),
            value: BigInt(0)
          }]
        }]
      })
    }),
    value: () => undefined
  })
