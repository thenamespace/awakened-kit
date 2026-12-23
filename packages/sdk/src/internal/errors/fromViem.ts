import * as Predicate from "effect/Predicate"
import { type Address, type Hex, isAddress, isHex } from "viem"

import type * as AgentError from "../../AgentError.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as ChainError from "../../ChainError.ts"
import * as ConfigError from "../../ConfigError.ts"
import * as WalletError from "../../WalletError.ts"
import { isAwakenedError } from "./awakenedError.ts"
import { causes, field, findCause, isNamed } from "./foreign.ts"
import { redactUrl } from "./redact.ts"
import { fromReadRevert, fromRevert, type Revert } from "./revert.ts"
import type { Where } from "./revertMap.ts"

const named = (error: unknown, ...names: ReadonlyArray<string>) => findCause(error, (cause) => isNamed(cause, names))
const hasCode = (error: unknown, code: number) =>
  findCause(error, (cause) => field(cause, "code", Predicate.isNumber) === code) !== undefined
const isAddressValue = (u: unknown): u is Address => Predicate.isString(u) && isAddress(u, { strict: false })
const urlOf = (cause: unknown) => {
  const url = field(cause, "url", Predicate.isString)

  return url === undefined ? undefined : redactUrl(url)
}

const fromWallet = (
  error: unknown,
  context: AwakenedError.Context
): WalletError.WalletError | ChainError.ChainError | undefined => {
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

const fromContract = <E>(
  error: unknown,
  context: AwakenedError.Context,
  translate: (revert: Revert, where: Where, context: AwakenedError.Context) => E
): E | ConfigError.ConfigError | undefined => {
  const where = { contract: context.contract, functionName: context.functionName, cause: error }

  const reverted = named(error, "ContractFunctionRevertedError")
  if (reverted !== undefined) {
    const decoded = Predicate.hasProperty(reverted, "data") ? reverted.data : undefined

    return translate(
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
  if (rawData !== undefined) return translate({ data: rawData }, where, context)

  if (named(error, "ExecutionRevertedError") !== undefined || hasCode(error, 3)) {
    let data: Hex | undefined
    for (const cause of causes(error)) {
      const candidate = field(cause, "data", isHex)
      if (candidate !== undefined && candidate.length > 2) {
        data = candidate
        break
      }
    }

    return translate({ data }, where, context)
  }

  if (named(error, "ContractFunctionZeroDataError") !== undefined) {
    return new ConfigError.ConfigError({
      reason: new ConfigError.ContractNotDeployed({ address: context.contract, cause: error }),
      ...context
    })
  }

  return undefined
}

const fromTransport = (error: unknown, context: AwakenedError.Context): ChainError.ChainError => {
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

// viem names the contract call on `ContractFunctionExecutionError`.
const locate = (error: unknown, context: AwakenedError.Context): AwakenedError.Context => {
  const execution = named(error, "ContractFunctionExecutionError")

  return execution === undefined ? context : {
    ...context,
    contract: context.contract ?? field(execution, "contractAddress", isAddressValue),
    functionName: context.functionName ?? field(execution, "functionName", Predicate.isString)
  }
}

/**
 * What reading the chain can fail with.
 *
 * @internal
 */
export type ReadError = ChainError.ChainError | ConfigError.ConfigError

/**
 * What asking a wallet, or sending a call, can fail with.
 *
 * @internal
 */
export type CallError = AgentError.AgentError | ReadError | WalletError.WalletError

// The app's own code runs here too: a wallet getter, or a signer. What it throws stays when a call can fail with it.
const isCallError = (error: unknown): error is CallError =>
  isAwakenedError(error) && ["AgentError", "ChainError", "ConfigError", "WalletError"].includes(error._tag)

/**
 * `fromViem` for a read. No wallet takes part, and a revert says nothing about who sends, so it stays a
 * `ContractReverted`.
 *
 * @internal
 */
export const fromRead = (error: unknown, context: AwakenedError.Context): ReadError => {
  const located = locate(error, context)

  return fromContract(error, located, fromReadRevert) ?? fromTransport(error, located)
}

/**
 * Translates a viem or ox error into an Awakened error, matching viem's error names along the cause chain so any
 * copy of viem works. Contract reverts are decoded against the agent contracts' errors. A failure the SDK does not
 * recognise is an RPC failure, with the original as its cause. An Awakened error a call can have stays as it is.
 *
 * @internal
 */
export const fromViem = (
  error: unknown,
  context: AwakenedError.Context
): CallError => {
  if (isCallError(error)) return error

  const located = locate(error, context)

  return fromWallet(error, located) ?? fromContract(error, located, fromRevert) ?? fromTransport(error, located)
}
