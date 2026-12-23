import * as Effect from "effect/Effect"
import { type Address, zeroAddress } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Payments from "../../Payments.ts"
import { adapterAbi } from "../abis.ts"
import { findAgent } from "../identity/find.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { readContract } from "../rpc/readContract.ts"

/**
 * The address an agent's payments go to, or `null` when none is set.
 *
 * @internal
 */
export const readPaymentAddress = (
  { contracts, reader }: NftContext,
  agentId: bigint
): Effect.Effect<Address | null, AwakenedError.AwakenedError> =>
  readContract(reader, {
    address: contracts.adapter,
    abi: adapterAbi,
    functionName: "getAgentWallet",
    args: [agentId]
  }).pipe(Effect.map((address) => address === zeroAddress ? null : address))

/** @internal */
export const get = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  options: Payments.get.Parameters
): Effect.fn.Return<Address | null, AwakenedError.AwakenedError> {
  const context = yield* Effect.fromResult(nftContext(awakened, options.nft, { operation: "Payments.get" }))
  const agent = yield* findAgent(context, options.agentId)

  return agent === undefined ? null : yield* readPaymentAddress(context, agent.agentId)
})
