/**
 * An amount of a token that an agent may spend each day, from its holder's own wallet. Kept out of the barrel, because few
 * wallets can do it and its standards are drafts: import `@awakened-fun/sdk/Budget`.
 *
 * **Details**
 *
 * - The holder allows it once, in the wallet (ERC-7715). The agent then spends it by itself (ERC-7710), with a key of its
 *   own.
 * - **The money comes from the holder's wallet, not from the NFT's**, and it stays there until it is spent.
 * - It belongs to the holder, so it does **not** end when the NFT is sold.
 * - MetaMask 13.23 and later can do it, for its smart accounts, on Ethereum, Base and Robinhood among others.
 *
 * @stability experimental
 * @since 0.1.0
 */
import type { Address, Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as InputError from "./InputError.ts"
import * as asking from "./internal/budget/request.ts"
import * as spending from "./internal/budget/spend.ts"
import { run } from "./internal/run.ts"
import type * as WalletError from "./WalletError.ts"
import type * as Write from "./Write.ts"

/**
 * A budget a holder gave. It is plain JSON, so you can store it. It has no key in it: only `spender` can use it.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Grant {
  readonly chainId: number
  /** The holder's account that the money comes from. */
  readonly payer: Address
  /** The agent's account that may spend it. */
  readonly spender: Address
  readonly token: Address
  /** The most units of the token each period, as digits. The holder can choose another amount than you asked for. */
  readonly amount: string
  /** How long a period is, in seconds. What is not spent does not add up. */
  readonly period: number
  /** The date it ends, as in `new Date(expires)`, or `null` when it does not. */
  readonly expires: string | null
  /** The ERC-7710 contract that checks the budget and sends the money. */
  readonly delegationManager: Address
  /** What the holder signed, for `delegationManager`. */
  readonly context: Hex
}

/**
 * Types of `Budget.isSupported`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace isSupported {
  /**
   * What `Budget.isSupported` asks.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /**
     * The chain of the token.
     *
     * @default the client's main chain
     */
    readonly chainId?: number | undefined
  }

  /**
   * Options for `Budget.isSupported`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the call: it rejects with `signal.reason`. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Budget.isSupported` fails with.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | WalletError.WalletError
}

/**
 * Checks whether the client's wallet can give a budget on a chain. It shows nothing to the holder.
 *
 * **Details**
 *
 * It asks `wallet_getSupportedExecutionPermissions` (ERC-7715) for `erc20-token-periodic`. A wallet that does not know the
 * method cannot.
 *
 * **Example** (Showing the button)
 *
 * ```ts
 * import * as Budget from "@awakened-fun/sdk/Budget"
 *
 * const canGiveBudget = await Budget.isSupported(awakened)
 * ```
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const isSupported = (awakened: Awakened.Awakened, options: isSupported.Options = {}): Promise<boolean> =>
  run(asking.isSupported(awakened, options), options)

/**
 * Types of `Budget.request`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace request {
  /**
   * What `Budget.request` asks for.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /** The agent's account: the address of a key that only the agent has. */
    readonly spender: Address
    readonly token: Address
    /** The most units of the token each period. */
    readonly amount: bigint
    /** How often the amount starts again. A month is 30 days. */
    readonly every: "hour" | "day" | "week" | "month"
    readonly expires: Date
    /** Why the agent needs it, which the wallet shows to the holder. */
    readonly reason?: string | undefined
    /**
     * The chain of the token.
     *
     * @default the client's main chain
     */
    readonly chainId?: number | undefined
  }

  /**
   * Options for `Budget.request`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the call: it rejects with `signal.reason`. A prompt that is open stays open. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Budget.request` fails with.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = isSupported.ErrorType | InputError.InputError
}

/**
 * Asks the holder, in their wallet, to let an agent spend an amount of a token each period. It costs no gas.
 *
 * **Details**
 *
 * - It sends `wallet_requestExecutionPermissions` (ERC-7715) for `erc20-token-periodic`, and checks the answer.
 * - The holder can change the amount and the end date in the wallet. **Read them from the grant.**
 * - It fails with `WalletError`: `PermissionsNotSupported` when the wallet cannot do it, and `UserRejected` when the
 *   holder says no.
 *
 * **Gotchas**
 *
 * - Do not make the NFT's wallet the `spender`. Whoever buys the NFT could then spend the seller's money.
 * - The holder ends a budget in the wallet. Your app is not told, and the next `Budget.spend` fails.
 *
 * **Example** (Ten USDC a day)
 *
 * ```ts
 * import * as Budget from "@awakened-fun/sdk/Budget"
 *
 * const grant = await Budget.request(awakened, {
 *   spender: agentKey,
 *   token: usdc,
 *   amount: 10_000_000n,
 *   every: "day",
 *   expires: new Date("2027-06-01")
 * })
 * await save(JSON.stringify(grant))
 * ```
 *
 * @see spend
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const request = (awakened: Awakened.Awakened, options: request.Options): Promise<Grant> =>
  run(asking.request(awakened, options), options)

/**
 * Types of `Budget.spend`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace spend {
  /**
   * Options for `Budget.spend`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly grant: Grant
    readonly to: Address
    /** Units of the grant's token. */
    readonly amount: bigint
  }

  /**
   * What planning `Budget.spend` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = InputError.InputError
}

/**
 * Sends tokens from a budget. The agent sends the write with its own key and pays the gas, and the tokens go from the
 * holder's wallet to `to`.
 *
 * **Details**
 *
 * - It calls `redeemDelegations` on the grant's `delegationManager` (ERC-7710), with a `transfer` of the token.
 * - It fails with `InputError` (`InvalidArgument`) when the client is not the grant's `spender`, or for more than the
 *   whole budget.
 * - It fails with `ChainError` (`ContractReverted`) before it is sent when the period's budget is used up, the budget
 *   ended, or the holder took it back. The `detail` of the reason has the words of the contract.
 * - It also fails with `InputError` (`InvalidArgument`) when the transaction moved no tokens from `payer` to `to`.
 *
 * **Gotchas**
 *
 * A grant from somebody else, such as a client of your server, can say anything. Check its `token` and its `payer` before you
 * work for its money.
 *
 * **Example** (Spending from a server)
 *
 * ```ts
 * import { Awakened, Write } from "@awakened-fun/sdk"
 * import * as Budget from "@awakened-fun/sdk/Budget"
 *
 * const agent = Awakened.make({ chain: base, account: agentAccount })
 * await Write.send(agent, Budget.spend({ grant, to: shop, amount: 2_000_000n }))
 * ```
 *
 * @see request
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const spend: (options: spend.Options) => Write.Write<void, spend.ErrorType> = spending.spend
