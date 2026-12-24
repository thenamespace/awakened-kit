import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import { type Address, encodeFunctionData, isAddressEqual, zeroAddress } from "viem"

import * as AgentError from "../../AgentError.ts"
import type * as NftWallet from "../../NftWallet.ts"
import type * as Plan from "../../Plan.ts"
import type * as Sale from "../../Sale.ts"
import type * as Write from "../../Write.ts"
import { adapterAbi, approvalAbi } from "../abis.ts"
import { fromRead, isRevert, type ReadError } from "../errors/fromViem.ts"
import { findAgents } from "../identity/find.ts"
import { fileWarnings } from "../identity/register.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { walletAddress } from "../nftWallet/address.ts"
import { readLock } from "../nftWallet/control.ts"
import { executeCalls } from "../nftWallet/execute.ts"
import { readExposure } from "../nftWallet/exposure.ts"
import { requireBlock } from "../nftWallet/history.ts"
import { make as makePlan } from "../plan/plan.ts"
import { isExhausted } from "../rpc/batch.ts"
import { call } from "../rpc/readContract.ts"
import { make as makeWrite } from "../write/write.ts"
import { holderOf, paidElsewhere } from "./report.ts"

const operation = "Sale.reset"

const closingCalls = ({ allowances, nfts, operators }: NftWallet.Exposure): ReadonlyArray<Plan.Call> => {
  const callOf = (to: Address, data: Plan.Call["data"]) => ({ to, data, value: BigInt(0) })

  return [
    ...Arr.map(
      allowances,
      ({ spender, token }) =>
        callOf(token, encodeFunctionData({ abi: approvalAbi, functionName: "approve", args: [spender, BigInt(0)] }))
    ),
    ...Arr.map(
      nfts,
      ({ address, tokenId }) =>
        callOf(address, encodeFunctionData({ abi: approvalAbi, functionName: "approve", args: [zeroAddress, tokenId] }))
    ),
    ...Arr.map(operators, ({ collection, operator }) =>
      callOf(
        collection,
        encodeFunctionData({ abi: approvalAbi, functionName: "setApprovalForAll", args: [operator, false] })
      ))
  ]
}

// Anybody can make a token that says it has an allowance and refuses to close it. One must not stop all the others. It runs as
// it will in the transaction, from the holder and through the wallet: a token can tell the difference.
const canRun = (
  context: NftContext,
  { holder, wallet }: { readonly holder: Address; readonly wallet: Address },
  closing: Plan.Call
): Effect.Effect<boolean, ReadError> => {
  const { nft, reader } = context

  return Effect.forEach(
    executeCalls(context, { nft }, wallet, [closing]),
    ({ data, to }) => call(reader, { from: holder, to, data }),
    { discard: true }
  ).pipe(
    Effect.as(true),
    Effect.catchIf(({ cause }) => isRevert(cause) || isExhausted(cause), () => Effect.succeed(false)),
    Effect.mapError(({ cause }) =>
      fromRead(cause, { ...reader.context, contract: closing.to, functionName: "eth_call" })
    )
  )
}

/**
 * The calls the NFT's wallet closes its allowances with, and a warning when some stay open.
 *
 * @internal
 */
export const closeAllowances = Effect.fnUntraced(function*(
  context: NftContext,
  { fromBlock, holder, wallet }: { readonly fromBlock: bigint; readonly holder: Address; readonly wallet: Address }
): Effect.fn.Return<
  { readonly calls: ReadonlyArray<Plan.Call>; readonly warnings: ReadonlyArray<Plan.Warning> },
  ReadError
> {
  const [exposure, lockedUntil] = yield* Effect.all([
    readExposure(context, wallet, fromBlock),
    readLock(context, wallet)
  ], { concurrency: "unbounded" })
  const wanted = closingCalls(exposure)
  const stay = (message: string) => [{ code: "ALLOWANCES_STAY", message }]
  if (lockedUntil !== undefined) {
    return {
      calls: [],
      warnings: wanted.length === 0 && exposure.isComplete ? [] : stay(
        `Others can still take from the NFT's wallet. It is locked until ${lockedUntil.toISOString()}. Reset it then.`
      )
    }
  }

  const calls = yield* Effect.filter(wanted, (closing) => canRun(context, { holder, wallet }, closing), {
    concurrency: "unbounded"
  })

  return {
    calls,
    warnings: calls.length === wanted.length && exposure.isComplete
      ? []
      : stay(
        "Others may still take from the NFT's wallet: a contract refuses to stop them, or the RPC hides old events."
      )
  }
})

/**
 * The call that stops an agent's payments.
 *
 * @internal
 */
export const clearPayment = ({ contracts }: NftContext, agentId: bigint): Plan.Call => ({
  to: contracts.adapter,
  data: encodeFunctionData({ abi: adapterAbi, functionName: "unsetAgentWallet", args: [agentId] }),
  value: BigInt(0)
})

/**
 * The call that gives the NFT's newest agent another file, once it has one.
 *
 * @internal
 */
export const replaceFile = Effect.fnUntraced(function*(
  { contracts, reader }: NftContext,
  agentId: bigint | undefined,
  fileUrl: string | undefined
): Effect.fn.Return<ReadonlyArray<Plan.Call>, AgentError.AgentError> {
  if (fileUrl === undefined) return []
  if (agentId === undefined) {
    return yield* new AgentError.AgentError({ reason: new AgentError.NotRegistered({}), ...reader.context })
  }

  return [{
    to: contracts.adapter,
    data: encodeFunctionData({ abi: adapterAbi, functionName: "setAgentURI", args: [agentId, fileUrl] }),
    value: BigInt(0)
  }]
})

/** @internal */
export const reset = (options: Sale.reset.Options): Write.Write<void, Sale.reset.ErrorType> =>
  makeWrite<void, Sale.reset.ErrorType>({
    operation,
    options,
    mayBeEmpty: true,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const { fileUrl, fromBlock = BigInt(0) } = options
      const context = yield* nftContext(awakened, options.nft, { operation, account })
      const { nft, reader } = context
      yield* requireBlock(fromBlock, reader.context)
      const wallet = walletAddress(context, { nft })
      const [holder, agents, from] = yield* Effect.all([
        holderOf(context),
        findAgents(context),
        sender(nft.chainId)
      ], { concurrency: "unbounded" })
      if (from !== undefined && !isAddressEqual(from, holder)) {
        return yield* new AgentError.AgentError({
          reason: new AgentError.NotHolder({ sender: from, holder }),
          ...reader.context,
          account: from
        })
      }

      const agentIds = Arr.map(agents, ({ agentId }) => agentId)
      const [paid, file, closing] = yield* Effect.all([
        paidElsewhere(context, agentIds, wallet),
        replaceFile(context, agentIds[0], fileUrl),
        closeAllowances(context, { fromBlock, holder, wallet })
      ], { concurrency: "unbounded" })
      const calls = [
        ...Arr.map(paid, ({ agentId }) => clearPayment(context, agentId)),
        ...file,
        ...executeCalls(context, { nft }, wallet, closing.calls)
      ]

      return makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: calls.length === 0 ? [] : [{
          id: "resetAgent",
          description: `Remove the last holder's settings from ${nft.address} #${nft.tokenId}`,
          calls
        }],
        warnings: [...fileWarnings(fileUrl ?? ""), ...closing.warnings]
      })
    }),
    value: () => undefined
  })
