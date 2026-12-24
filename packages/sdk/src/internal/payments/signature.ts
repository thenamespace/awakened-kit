import * as Effect from "effect/Effect"
import { type Address, hashTypedData, type Hex } from "viem"
import { signTypedData } from "viem/actions"

import type * as Payments from "../../Payments.ts"
import { type CallError, fromViem, type ReadError } from "../errors/fromViem.ts"
import type { NftContext } from "../nft/reader.ts"
import { acceptedSignature } from "../nftWallet/signature.ts"
import { blockTimestamp } from "../rpc/readContract.ts"
import type { Signer } from "../write/signer.ts"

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
 * What a plan has before anybody signed: a permission that is right, except that nobody gave it.
 *
 * @internal
 */
export const unsignedPermission = (reader: NftContext["reader"]): Effect.Effect<Permission, ReadError> =>
  Effect.map(blockTimestamp(reader), (now) => ({ deadline: now + lifetime, signature: "0x" }))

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
    /** Whether `to` is the NFT's own wallet, which reads signatures its own way. */
    readonly isWallet: boolean
    readonly signer: Payments.Signer | undefined
    readonly wallet: Signer
  }
): Effect.fn.Return<Permission, CallError> {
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
  const attempt = (sign: () => Promise<Hex>) =>
    Effect.tryPromise({
      try: sign,
      catch: (error) =>
        fromViem(error, {
          ...reader.context,
          contract: contracts.identityRegistry,
          functionName: "eth_signTypedData_v4"
        })
    })
  const { signer } = options
  if (signer !== undefined) return { deadline, signature: yield* attempt(() => signer.signTypedData(typedData)) }

  const { account, address, wallet } = options.wallet
  const signature = yield* attempt(() => signTypedData(wallet, { account, ...typedData }))

  return {
    deadline,
    signature: options.isWallet ? yield* acceptedSignature(signature, hashTypedData(typedData), address) : signature
  }
})
