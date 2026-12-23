import * as Effect from "effect/Effect"
import type { Address, Hex } from "viem"
import { signTypedData } from "viem/actions"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Payments from "../../Payments.ts"
import { fromViem } from "../errors/fromViem.ts"
import type { NftContext } from "../nft/reader.ts"
import { blockTimestamp } from "../rpc/readContract.ts"
import type { PlanContext } from "../write/write.ts"

/**
 * The permission an address gives to receive an agent's payments.
 *
 * @internal
 */
export interface Permission {
  readonly deadline: bigint
  readonly signature: Hex
}

// The registry refuses more than 5 minutes, counted from the block the transaction lands in.
const lifetime = BigInt(240)

/**
 * Asks for the signature that lets an agent's payments go to `to`: `options.signer`'s, else the sending wallet's. The
 * identity registry checks it, for the agent's owner there, which is the adapter.
 *
 * @internal
 */
export const askPermission = Effect.fnUntraced(function*(
  { contracts, nft, reader }: NftContext,
  options: {
    readonly agentId: bigint
    readonly to: Address
    readonly signer: Payments.Signer | undefined
    readonly wallet: PlanContext["signer"]
  }
): Effect.fn.Return<Permission, AwakenedError.AwakenedError> {
  const { agentId, to } = options
  const deadline = (yield* blockTimestamp(reader)) + lifetime
  const typedData: Payments.TypedData = {
    domain: {
      name: "ERC8004IdentityRegistry",
      version: "1",
      chainId: nft.chainId,
      verifyingContract: contracts.identityRegistry
    },
    types: {
      AgentWalletSet: [
        { name: "agentId", type: "uint256" },
        { name: "newWallet", type: "address" },
        { name: "owner", type: "address" },
        { name: "deadline", type: "uint256" }
      ]
    },
    primaryType: "AgentWalletSet",
    message: { agentId, newWallet: to, owner: contracts.adapter, deadline }
  }
  const { signer } = options
  const sign = signer === undefined
    ? Effect.map(
      options.wallet(nft.chainId),
      ({ account, wallet }) => () => signTypedData(wallet, { account, ...typedData })
    )
    : Effect.succeed(() => signer.signTypedData(typedData))
  const signature = yield* Effect.flatMap(sign, (run) =>
    Effect.tryPromise({
      try: run,
      catch: (error) =>
        fromViem(error, {
          ...reader.context,
          contract: contracts.identityRegistry,
          functionName: "eth_signTypedData_v4"
        })
    }))

  return { deadline, signature }
})
