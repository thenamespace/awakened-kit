import * as Effect from "effect/Effect"
import { type Address, encodeFunctionData, isAddress, isAddressEqual, zeroAddress } from "viem"

import * as AgentError from "../../AgentError.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as ConfigError from "../../ConfigError.ts"
import type * as Delegate from "../../Delegate.ts"
import * as InputError from "../../InputError.ts"
import type * as Write from "../../Write.ts"
import { delegateRegistryAbi } from "../abis.ts"
import { nftContext } from "../nft/reader.ts"
import { delegateRights, readToken } from "../nft/token.ts"
import { requireSingleOwner } from "../nftWallet/address.ts"
import { make as makePlan } from "../plan/plan.ts"
import { readContract } from "../rpc/readContract.ts"
import { make as makeWrite } from "../write/write.ts"

// A delegate has no meaning without delegate.xyz on the chain, or for a token that many hold.
const delegateContext = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  { address, nft }: Delegate.Selection,
  where: AwakenedError.Context
) {
  const context = yield* nftContext(awakened, nft, where)
  const { contracts: { delegateRegistry }, reader } = context
  if (!isAddress(address, { strict: false }) || isAddressEqual(address, zeroAddress)) {
    return yield* new InputError.InputError({
      reason: new InputError.InvalidArgument({ argument: "address", input: address }),
      ...reader.context
    })
  }
  if (delegateRegistry === undefined) {
    return yield* new ConfigError.ConfigError({
      reason: new ConfigError.UnsupportedOnDeployment({ feature: "delegate.xyz" }),
      ...reader.context
    })
  }
  const token = yield* readToken(context)
  yield* requireSingleOwner(context, token)

  return { nft: context.nft, reader, delegateRegistry, holder: token.holder ?? zeroAddress }
})

/** @internal */
export const isAllowed = Effect.fn("Delegate.isAllowed")(function*(
  awakened: Awakened.Awakened,
  options: Delegate.Selection
): Effect.fn.Return<boolean, Delegate.ErrorType> {
  const { delegateRegistry, holder, nft, reader } = yield* delegateContext(awakened, options, {
    operation: "Delegate.isAllowed"
  })

  return yield* readContract(reader, {
    address: delegateRegistry,
    abi: delegateRegistryAbi,
    functionName: "checkDelegateForERC721",
    args: [options.address, holder, nft.address, nft.tokenId, delegateRights]
  })
})

const delegate = (
  options: Delegate.Selection,
  { enable, id, operation, verb }: {
    readonly operation: string
    readonly id: string
    readonly verb: string
    readonly enable: boolean
  }
): Write.Write<void, Delegate.ErrorType> =>
  makeWrite<void, Delegate.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const { delegateRegistry, holder, nft, reader } = yield* delegateContext(awakened, options, {
        operation,
        account
      })
      // delegate.xyz takes a delegation from anybody and it counts for the holder's only, so this would land and do
      // nothing.
      const from: Address | undefined = yield* sender(nft.chainId)
      if (from !== undefined && !isAddressEqual(from, holder)) {
        return yield* new AgentError.AgentError({
          reason: new AgentError.NotHolder({ sender: from, holder, detail: "a delegate cannot choose others" }),
          ...reader.context,
          account: from
        })
      }

      return makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id,
          description: `${verb} ${options.address} manage the agent of ${nft.address} #${nft.tokenId}`,
          calls: [{
            to: delegateRegistry,
            data: encodeFunctionData({
              abi: delegateRegistryAbi,
              functionName: "delegateERC721",
              args: [options.address, nft.address, nft.tokenId, delegateRights, enable]
            }),
            value: BigInt(0)
          }]
        }]
      })
    }),
    value: () => undefined
  })

/** @internal */
export const allow = (options: Delegate.Selection): Write.Write<void, Delegate.ErrorType> =>
  delegate(options, { operation: "Delegate.allow", id: "allowDelegate", verb: "Let", enable: true })

/** @internal */
export const remove = (options: Delegate.Selection): Write.Write<void, Delegate.ErrorType> =>
  delegate(options, { operation: "Delegate.remove", id: "removeDelegate", verb: "No longer let", enable: false })
