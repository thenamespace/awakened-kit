import * as Effect from "effect/Effect"
import { encodeFunctionData, type Hex } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Claim from "../../Claim.ts"
import type * as Plan from "../../Plan.ts"
import type * as Write from "../../Write.ts"
import { adapterAbi } from "../abis.ts"
import { bindingHash } from "../identity/bindingHash.ts"
import { fileWarnings } from "../identity/register.ts"
import { nftContext } from "../nft/reader.ts"
import { readToken, standardIds } from "../nft/token.ts"
import { make as makePlan } from "../plan/plan.ts"
import { make as makeWrite } from "../write/write.ts"

const operation = "Claim.make"

const claims = new WeakMap<Plan.Plan, Hex>()

/** @internal */
export const make = (options: Claim.make.Options): Write.Write<Claim.Claimed, AwakenedError.AwakenedError> =>
  makeWrite<Claim.Claimed, AwakenedError.AwakenedError>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened }) {
      const context = yield* Effect.fromResult(nftContext(awakened, options.nft, { operation, account }))
      const { contracts, nft } = context
      const standard = standardIds[(yield* readToken(context)).standard]
      const plan = makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id: "claim",
          description: `Claim an identity for ${nft.address} #${nft.tokenId}`,
          calls: [{
            to: contracts.adapter,
            data: encodeFunctionData({
              abi: adapterAbi,
              functionName: "counterfactualRegister",
              args: [standard, nft.address, nft.tokenId, options.fileUrl]
            }),
            value: BigInt(0)
          }]
        }],
        warnings: fileWarnings(options.fileUrl)
      })
      claims.set(plan, bindingHash(context, standard))

      return plan
    }),
    value: (plan) => {
      const ubid = claims.get(plan)
      if (ubid === undefined) throw new Error("@awakened/sdk: the plan was not made by Claim.make")

      return { ubid }
    }
  })
