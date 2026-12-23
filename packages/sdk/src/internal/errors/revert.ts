import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import * as Result from "effect/Result"
import { type Address, decodeErrorResult, type Hex } from "viem"

import type * as AgentError from "../../AgentError.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as ChainError from "../../ChainError.ts"
import type * as WalletError from "../../WalletError.ts"
import { contractErrors } from "./contractErrors.ts"
import { requireMap, revertMap, type Where } from "./revertMap.ts"

/**
 * A contract revert, decoded by viem or still raw.
 *
 * @internal
 */
export interface Revert {
  readonly errorName?: string | undefined
  readonly args?: ReadonlyArray<unknown> | undefined
  readonly data?: Hex | undefined
}

/**
 * A decoded revert and the contract that raised it, kept beside the error it was translated into.
 *
 * @internal
 */
export interface Reverted extends Revert {
  readonly contract?: Address | undefined
}

// Beside the error, not on it: errors are public values, and a write explains its reverts from the raw data.
const reverts = new WeakMap<AwakenedError.AwakenedError, Reverted>()

/**
 * The revert an error was translated from, when it came from one: what a write's explainers read.
 *
 * @internal
 */
export const revertOf = (error: AwakenedError.AwakenedError): Reverted | undefined => reverts.get(error)

/**
 * Remembers `cause`'s revert for `error` too: a wallet says that a bundle failed, and only its calls run again say why.
 *
 * @internal
 */
export const withRevertOf = <E extends AwakenedError.AwakenedError>(
  error: E,
  cause: AwakenedError.AwakenedError | undefined
): E => {
  const revert = cause === undefined ? undefined : revertOf(cause)
  if (revert !== undefined) reverts.set(error, revert)

  return error
}

const decode = (revert: Revert): Revert => {
  if (revert.errorName !== undefined || revert.data === undefined) return revert

  const data = revert.data
  const decoded = Result.try(() => decodeErrorResult({ abi: contractErrors, data }))

  // Data none of the contracts declares stays raw: `ContractReverted` keeps it for the caller to decode.
  return Result.isSuccess(decoded)
    ? { errorName: decoded.success.errorName, args: decoded.success.args, data }
    : revert
}

/**
 * Translates a contract revert into an Awakened error, which remembers the revert (`revertOf`).
 *
 * @internal
 */
export const fromRevert = (
  revert: Revert,
  where: Where,
  context: AwakenedError.Context
): AgentError.AgentError | ChainError.ChainError | WalletError.WalletError => {
  const decoded = decode(revert)
  const error = translate(decoded, where, context)
  reverts.set(error, { ...decoded, contract: where.contract })

  return error
}

/**
 * The error of a read that reverted: what the contract said, as it said it.
 *
 * @internal
 */
export const fromReadRevert = (
  revert: Revert,
  where: Where,
  context: AwakenedError.Context
): ChainError.ChainError => contractReverted(decode(revert), where, context)

const translate = (
  revert: Revert,
  where: Where,
  context: AwakenedError.Context
): AgentError.AgentError | ChainError.ChainError | WalletError.WalletError => {
  const { args = [], errorName } = revert
  const message = requireMessage(revert)
  // `Record.get` reads own keys only: a revert message can be any text, `constructor` included.
  const mapper = message === undefined ? Rec.get(revertMap, errorName ?? "") : Rec.get(requireMap, message)

  return Option.isSome(mapper) ? mapper.value(args, where)(context) : contractReverted(revert, where, context)
}

// The text of a `require`.
const requireMessage = ({ args = [], errorName }: Revert): string | undefined =>
  errorName === "Error" && Predicate.isString(args[0]) ? args[0] : undefined

const contractReverted = (revert: Revert, where: Where, context: AwakenedError.Context): ChainError.ChainError => {
  const { args = [], data, errorName } = revert
  const message = requireMessage(revert)

  return new ChainError.ChainError({
    reason: new ChainError.ContractReverted({
      errorName,
      args,
      data,
      // The contract's own words say more than the name `Error`.
      ...(message === undefined ? {} : { detail: message }),
      cause: where.cause
    }),
    ...context
  })
}
