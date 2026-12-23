import * as Predicate from "effect/Predicate"
import { type Address, isAddress, zeroAddress } from "viem"

import * as AgentError from "../../AgentError.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as WalletError from "../../WalletError.ts"

/**
 * What the translation knows about the reverted call.
 *
 * @internal
 */
export interface Where {
  readonly contract?: Address | undefined
  readonly functionName?: string | undefined
  /** The failure the revert was read from, kept as the reason's cause. */
  readonly cause?: unknown
}

/**
 * The family error for one decoded contract error, given where it happened.
 *
 * @internal
 */
export type Mapper = (
  args: ReadonlyArray<unknown>,
  where: Where
) => (context: AwakenedError.Context) => AgentError.AgentError | WalletError.WalletError

const wallet = (reason: WalletError.Reason) => (context: AwakenedError.Context) =>
  new WalletError.WalletError({ reason, ...context })

const agent = (reason: AgentError.Reason) => (context: AwakenedError.Context) =>
  new AgentError.AgentError({ reason, ...context })

// Revert arguments are decoded against the error's signature, which the table's rows know and TypeScript can't.
const bigintAt = (args: ReadonlyArray<unknown>, index: number): bigint | undefined => {
  const value = args[index]

  return Predicate.isBigInt(value) ? value : undefined
}

const addressAt = (args: ReadonlyArray<unknown>, index: number): Address | undefined => {
  const value = args[index]

  return Predicate.isString(value) && isAddress(value, { strict: false }) ? value : undefined
}

/**
 * Contract error name → Awakened error.
 *
 * @internal
 */
export const revertMap: { readonly [errorName: string]: Mapper } = {
  // The adapter checks the holder again in the transaction: the NFT was sold since the write was planned.
  NotController: (args, where) =>
    agent(new AgentError.NotHolder({ sender: addressAt(args, 0) ?? zeroAddress, cause: where.cause })),
  UnknownAgent: (args, where) =>
    agent(new AgentError.NotRegistered({ agentId: bigintAt(args, 0), cause: where.cause })),
  ERC20InsufficientBalance: (args, where) =>
    wallet(
      new WalletError.InsufficientTokenBalance({
        token: where.contract,
        available: bigintAt(args, 1),
        required: bigintAt(args, 2),
        cause: where.cause
      })
    ),
  ERC20InsufficientAllowance: (args, where) =>
    wallet(
      new WalletError.InsufficientAllowance({
        token: where.contract,
        available: bigintAt(args, 1),
        required: bigintAt(args, 2),
        cause: where.cause
      })
    )
}

const tokenBalanceTooLow: Mapper = (_, where) =>
  wallet(new WalletError.InsufficientTokenBalance({ token: where.contract, cause: where.cause }))
const allowanceTooLow: Mapper = (_, where) =>
  wallet(new WalletError.InsufficientAllowance({ token: where.contract, cause: where.cause }))

/**
 * `require` messages (`Error(string)` reverts) → Awakened error, for tokens older than custom errors, USDC among them.
 *
 * @internal
 */
export const requireMap: { readonly [message: string]: Mapper } = {
  "ERC20: transfer amount exceeds balance": tokenBalanceTooLow,
  "ERC20: transfer amount exceeds allowance": allowanceTooLow,
  "ERC20: insufficient allowance": allowanceTooLow
}
