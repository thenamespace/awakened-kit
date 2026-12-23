import * as Effect from "effect/Effect"
import { hexToBytes } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as Metadata from "../../Metadata.ts"
import { adapterAbi } from "../abis.ts"
import { findAgent } from "../identity/find.ts"
import { nftContext } from "../nft/reader.ts"
import { readContract } from "../rpc/readContract.ts"

/** @internal */
export const get = Effect.fn("Metadata.get")(function*(
  awakened: Awakened.Awakened,
  options: Metadata.get.Parameters
): Effect.fn.Return<Uint8Array | null, Metadata.get.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation: "Metadata.get" })
  const agent = yield* findAgent(context, options.agentId)
  if (agent === undefined) return null

  const value = yield* readContract(context.reader, {
    address: context.contracts.adapter,
    abi: adapterAbi,
    functionName: "getMetadata",
    args: [agent.agentId, options.key]
  })

  return value === "0x" ? null : hexToBytes(value)
})
