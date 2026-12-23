import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import { type Address, decodeFunctionData, encodeFunctionData, erc20Abi, isAddressEqual } from "viem"

import type * as NftWallet from "../../NftWallet.ts"
import type * as Plan from "../../Plan.ts"
import * as WalletError from "../../WalletError.ts"
import { accountAbi } from "../abis.ts"
import type { NftContext } from "../nft/reader.ts"
import { nativeBalance, probeContract } from "../rpc/readContract.ts"
import type { Reader } from "../rpc/reader.ts"
import type { Explainer } from "../write/explain.ts"

// A plain call. The others (delegatecall, create and create2) could take the wallet over.
const plainCall = 0

/**
 * Whether the wallet runs several calls at once. Every ERC-6551 wallet has `execute`; the batch is Tokenbound's own.
 *
 * @internal
 */
export const batches = (
  { contracts }: NftContext,
  { implementation = contracts.accountImplementation }: NftWallet.Selection
): boolean => isAddressEqual(implementation, contracts.accountImplementation)

/**
 * The calls that run `calls` from the wallet at `address`, in one when they can share it. The wallet pays their value
 * from its own balance.
 *
 * @internal
 */
export const executeCalls = (
  context: NftContext,
  options: NftWallet.Selection,
  address: Address,
  calls: ReadonlyArray<Plan.Call>
): ReadonlyArray<Plan.Call> => {
  if (calls.length > 1 && batches(context, options)) {
    return [{
      to: address,
      data: encodeFunctionData({
        abi: accountAbi,
        functionName: "executeBatch",
        args: [Arr.map(calls, (call) => ({ ...call, operation: plainCall }))]
      }),
      value: BigInt(0)
    }]
  }

  return Arr.map(calls, ({ data, to, value }) => ({
    to: address,
    data: encodeFunctionData({ abi: accountAbi, functionName: "execute", args: [to, value, data, plainCall] }),
    value: BigInt(0)
  }))
}

const callsIn = ({ data }: Plan.Call): ReadonlyArray<Plan.Call> => {
  const decoded = Result.getOrUndefined(Result.try(() => decodeFunctionData({ abi: accountAbi, data })))
  if (decoded?.functionName === "executeBatch") return decoded.args[0]
  if (decoded?.functionName !== "execute") return []
  const [to, value, inner] = decoded.args

  return [{ to, value, data: inner }]
}

interface TokenTransfer {
  readonly token: Address
  readonly amount: bigint
}

const tokenTransferIn = ({ data, to: token }: Plan.Call): TokenTransfer | undefined => {
  const decoded = Result.getOrUndefined(Result.try(() => decodeFunctionData({ abi: erc20Abi, data })))

  return decoded?.functionName === "transfer" ? { token, amount: decoded.args[1] } : undefined
}

// The first token the wallet has too little of. Only `decimals` tells a token from an old NFT with the same `transfer`.
const missingToken = Effect.fnUntraced(function*(reader: Reader, wallet: Address, calls: ReadonlyArray<Plan.Call>) {
  const transfers: Array<TokenTransfer> = []
  for (const call of calls) {
    const transfer = tokenTransferIn(call)
    // Another call may bring tokens in, so what the wallet has now says nothing about the transfers after it.
    if (transfer === undefined) break
    transfers.push(transfer)
  }

  for (const { token } of transfers) {
    const [available, decimals] = yield* Effect.all([
      probeContract(reader, { address: token, abi: erc20Abi, functionName: "balanceOf", args: [wallet] }),
      probeContract(reader, { address: token, abi: erc20Abi, functionName: "decimals" })
    ], { concurrency: "unbounded" })
    const required = Arr.reduce(
      transfers,
      BigInt(0),
      (total, other) => isAddressEqual(other.token, token) ? total + other.amount : total
    )
    if (available !== undefined && decimals !== undefined && available < required) return { token, available, required }
  }

  return undefined
})

/**
 * Explains a revert inside the wallet: it lacks the ETH or the tokens its calls send. The revert names the wallet, not
 * the token, and many tokens revert with an error of their own or none.
 *
 * @internal
 */
export const explainExecution: Explainer<WalletError.WalletError> = Effect.fnUntraced(
  function*({ context, error, plan, reader, revert }) {
    const wallet = revert.contract
    if (wallet === undefined) return Option.none()
    const calls = Arr.flatMap(
      Arr.filter(plan.calls, (call) => isAddressEqual(call.to, wallet)),
      callsIn
    )
    if (calls.length === 0) return Option.none()

    const explained = (reason: WalletError.Reason) => Option.some(new WalletError.WalletError({ reason, ...context }))
    const missing = yield* missingToken(reader, wallet, calls).pipe(Effect.orElseSucceed(() => undefined))
    if (missing !== undefined) return explained(new WalletError.InsufficientTokenBalance({ ...missing, cause: error }))

    if (error._tag === "WalletError" && error.reason._tag === "InsufficientTokenBalance") {
      const { available, cause, required } = error.reason

      return explained(new WalletError.InsufficientTokenBalance({ available, required, cause }))
    }

    // A call that sends more than the wallet has fails without a word.
    if (revert.data !== undefined && revert.data !== "0x") return Option.none()
    const required = Arr.reduce(calls, BigInt(0), (total, { value }) => total + value)
    const available = yield* nativeBalance(reader, wallet).pipe(Effect.orElseSucceed(() => undefined))

    return available !== undefined && available < required
      ? explained(
        new WalletError.InsufficientEth({
          available,
          required,
          cause: error,
          detail: `the NFT's wallet ${wallet} pays for what it sends`
        })
      )
      : Option.none()
  }
)
