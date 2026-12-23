import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import { encodeFunctionData, toHex } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import * as InputError from "../../InputError.ts"
import type * as Metadata from "../../Metadata.ts"
import type * as Write from "../../Write.ts"
import { adapterAbi } from "../abis.ts"
import { explainGuess, planAgent } from "../identity/planAgent.ts"
import { make as makePlan } from "../plan/plan.ts"
import { make as makeWrite } from "../write/write.ts"

const operation = "Metadata.set"

// The registry keeps the payment address in the first, and the adapter its link to the NFT in the second.
const reserved: ReadonlyArray<string> = ["agentWallet", "agent-binding"]

/** @internal */
export const set = (options: Metadata.set.Options): Write.Write<void, AwakenedError.AwakenedError> =>
  makeWrite<void, AwakenedError.AwakenedError>({
    operation,
    options,
    explain: [explainGuess],
    plan: Effect.fnUntraced(function*(planContext) {
      const entries = Object.entries(options.entries)
      const reservedKey = entries.find(([key]) => reserved.includes(key))?.[0]
      if (entries.length === 0 || reservedKey !== undefined) {
        return yield* new InputError.InputError({
          reason: new InputError.InvalidArgument({
            argument: "entries",
            input: reservedKey ?? options.entries,
            detail: reservedKey === undefined ? "it is empty" : "the agent contracts keep this key for themselves"
          }),
          operation,
          account: planContext.account
        })
      }

      const { agentId, context } = yield* planAgent(planContext, options, operation)

      return makePlan({
        operation,
        chainId: context.nft.chainId,
        account: planContext.account,
        steps: [{
          id: "setMetadata",
          description: `Store ${Arr.join(Arr.map(entries, ([key]) => key), ", ")} on agent ${agentId}`,
          calls: [{
            to: context.contracts.adapter,
            data: encodeFunctionData({
              abi: adapterAbi,
              functionName: "setMetadataBatch",
              args: [
                agentId,
                Arr.map(entries, ([metadataKey, value]) => ({ metadataKey, metadataValue: toHex(value) }))
              ]
            }),
            value: BigInt(0)
          }]
        }]
      })
    }),
    value: () => undefined
  })
