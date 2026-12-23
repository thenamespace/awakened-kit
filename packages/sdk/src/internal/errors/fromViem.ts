import * as Predicate from "effect/Predicate"
import { type Address, type Hex, isAddress, isHex } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import * as ChainError from "../../ChainError.ts"
import * as ConfigError from "../../ConfigError.ts"
import * as WalletError from "../../WalletError.ts"
import { isAwakenedError } from "./awakenedError.ts"
import { causes, field, findCause, isNamed } from "./foreign.ts"
import { redactUrl } from "./redact.ts"
import { fromRevert } from "./revert.ts"

const named = (error: unknown, ...names: ReadonlyArray<string>) => findCause(error, (cause) => isNamed(cause, names))
const hasCode = (error: unknown, code: number) =>
  findCause(error, (cause) => field(cause, "code", Predicate.isNumber) === code) !== undefined
const isAddressValue = (u: unknown): u is Address => Predicate.isString(u) && isAddress(u, { strict: false })
const urlOf = (cause: unknown) => {
  const url = field(cause, "url", Predicate.isString)

  return url === undefined ? undefined : redactUrl(url)
}

const fromWallet = (error: unknown, context: AwakenedError.Context): AwakenedError.AwakenedError | undefined => {
  const wallet = (reason: WalletError.Reason) => new WalletError.WalletError({ reason, ...context })

  if (named(error, "UserRejectedRequestError") !== undefined || hasCode(error, 4001)) {
    return wallet(new WalletError.UserRejected({ cause: error }))
  }
  if (named(error, "InsufficientFundsError") !== undefined) {
    return wallet(new WalletError.InsufficientEth({ cause: error }))
  }
  if (named(error, "ChainMismatchError") !== undefined) {
    return wallet(new WalletError.ChainMismatch({ expectedChainId: context.chainId, cause: error }))
  }
  // viem's `AccountNotFoundError` means no account was passed and the client has none.
  if (named(error, "AccountNotFoundError") !== undefined) {
    return wallet(new WalletError.WalletNotConfigured({ cause: error }))
  }
  // The wallet refused the capability (5700), its holder the account upgrade (5750), or it sends no atomic bundles (5760).
  if (
    named(
      error,
      "UnsupportedNonOptionalCapabilityError",
      "AtomicReadyWalletRejectedUpgradeError",
      "AtomicityNotSupportedError"
    ) !== undefined
  ) {
    return wallet(new WalletError.WalletBatchUnsupported({ cause: error }))
  }
  if (named(error, "NonceTooLowError", "NonceTooHighError") !== undefined) {
    return new ChainError.ChainError({ reason: new ChainError.NonceConflict({ cause: error }), ...context })
  }
  if (named(error, "WaitForTransactionReceiptTimeoutError", "WaitForCallsStatusTimeoutError") !== undefined) {
    return new ChainError.ChainError({ reason: new ChainError.ReceiptTimeout({ cause: error }), ...context })
  }

  return undefined
}

const fromContract = (
  error: unknown,
  context: AwakenedError.Context
): AwakenedError.AwakenedError | undefined => {
  const where = { contract: context.contract, functionName: context.functionName, cause: error }

  const reverted = named(error, "ContractFunctionRevertedError")
  if (reverted !== undefined) {
    const decoded = Predicate.hasProperty(reverted, "data") ? reverted.data : undefined

    return fromRevert(
      {
        errorName: field(decoded, "errorName", Predicate.isString),
        args: field(decoded, "args", Array.isArray),
        data: field(reverted, "raw", isHex)
      },
      where,
      context
    )
  }

  // `eth_call` reverts arrive as a `RawContractError`, or as JSON-RPC code 3 with the revert data on the RPC error.
  const raw = named(error, "RawContractError")
  const rawData = field(raw, "data", isHex) ?? field(field(raw, "data", Predicate.isObject), "data", isHex)
  if (rawData !== undefined) return fromRevert({ data: rawData }, where, context)

  if (named(error, "ExecutionRevertedError") !== undefined || hasCode(error, 3)) {
    let data: Hex | undefined
    for (const cause of causes(error)) {
      const candidate = field(cause, "data", isHex)
      if (candidate !== undefined && candidate.length > 2) {
        data = candidate
        break
      }
    }

    return fromRevert({ data }, where, context)
  }

  if (named(error, "ContractFunctionZeroDataError") !== undefined) {
    return new ConfigError.ConfigError({
      reason: new ConfigError.ContractNotDeployed({ address: context.contract, cause: error }),
      ...context
    })
  }

  return undefined
}

const fromTransport = (error: unknown, context: AwakenedError.Context): AwakenedError.AwakenedError => {
  const chain = (reason: ChainError.Reason) => new ChainError.ChainError({ reason, ...context })
  const http = named(error, "HttpRequestError")
  const status = field(http, "status", Predicate.isNumber)

  if (status === 429 || named(error, "LimitExceededRpcError") !== undefined || hasCode(error, -32005)) {
    return chain(new ChainError.RateLimited({ url: urlOf(http), cause: error }))
  }
  if (named(error, "TimeoutError") !== undefined) {
    return chain(new ChainError.RpcTimeout({ url: urlOf(named(error, "TimeoutError")), cause: error }))
  }

  const request = named(error, "HttpRequestError", "RpcRequestError", "WebSocketRequestError", "SocketClosedError")

  return chain(new ChainError.RpcRequestFailed({ url: urlOf(request), status, cause: error }))
}

/**
 * Whether a failed call reverted, as opposed to failing to reach the chain or finding no contract.
 *
 * @internal
 */
export const isRevert = (error: unknown): boolean =>
  named(error, "ContractFunctionRevertedError", "RawContractError", "ExecutionRevertedError") !== undefined
  || hasCode(error, 3)

/**
 * The name of the contract error a failed call reverted with, when its ABI declares it.
 *
 * @internal
 */
export const revertNameOf = (error: unknown): string | undefined =>
  field(
    field(named(error, "ContractFunctionRevertedError"), "data", Predicate.isObject),
    "errorName",
    Predicate.isString
  )

/**
 * Whether a call answered with nothing, or with data the function's ABI does not fit: no contract is there, or another
 * one than expected.
 *
 * @internal
 */
export const isUnreadable = (error: unknown): boolean =>
  named(
    error,
    "ContractFunctionZeroDataError",
    "AbiDecodingZeroDataError",
    "AbiDecodingDataSizeTooSmallError",
    "InvalidBytesBooleanError",
    "PositionOutOfBoundsError"
  ) !== undefined

/**
 * Translates a viem or ox error into an Awakened error, matching viem's error names along the cause chain so any
 * copy of viem works. Contract reverts are decoded against the agent contracts' errors. A failure the SDK does not
 * recognise is an RPC failure, with the original as its cause. Awakened errors pass through unchanged.
 *
 * @internal
 */
export const fromViem = (
  error: unknown,
  context: AwakenedError.Context
): AwakenedError.AwakenedError => {
  if (isAwakenedError(error)) return error

  // viem names the contract call on `ContractFunctionExecutionError`.
  const execution = named(error, "ContractFunctionExecutionError")
  const located = execution === undefined ? context : {
    ...context,
    contract: context.contract ?? field(execution, "contractAddress", isAddressValue),
    functionName: context.functionName ?? field(execution, "functionName", Predicate.isString)
  }

  return fromWallet(error, located) ?? fromContract(error, located) ?? fromTransport(error, located)
}
