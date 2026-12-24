/**
 * Selling an agent with its NFT. Kept out of the barrel, because few apps trade: import `@awakened-fun/sdk/Sale`.
 *
 * **Details**
 *
 * - Whoever gets the NFT gets the agent, and control of the NFT's wallet with all that is in it. That happens at once, on any
 *   market.
 * - Some of the seller's settings stay. `getReport` lists them for a buyer, and `reset` removes them.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { Address } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as Endpoints from "./Endpoints.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import { run } from "./internal/run.ts"
import * as reporting from "./internal/sale/report.ts"
import * as resetting from "./internal/sale/reset.ts"
import type * as Nft from "./Nft.ts"
import type * as NftWallet from "./NftWallet.ts"
import type * as Write from "./Write.ts"

/**
 * What is in the NFT's wallet.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Contents {
  /** The chain's own money, in wei. */
  readonly native?: bigint | undefined
  /** ERC-20 tokens, each in its smallest unit. */
  readonly tokens?: ReadonlyArray<{ readonly token: Address; readonly amount: bigint }> | undefined
  /** ERC-721 NFTs. */
  readonly nfts?: ReadonlyArray<{ readonly address: Address; readonly tokenId: bigint }> | undefined
}

/**
 * What a `Warning` is about.
 *
 * **Details**
 *
 * | Code | What a buyer should know |
 * | --- | --- |
 * | `WALLET_NOT_LOCKED` | The seller can empty the NFT's wallet until the moment of the sale |
 * | `WALLET_NOT_FULLY_LOCKED` | It is locked, and tokens such as USDC can still leave it with a signature |
 * | `ALLOWANCES_OPEN` | Others may take from it, before **and after** the sale |
 * | `LOCKED_AFTER_SALE` | The buyer cannot use it until the lock ends |
 * | `PAYMENT_ADDRESS_STAYS` | The agent is still paid at somebody else's address after the sale |
 * | `FILE_HOSTED_BY_SELLER` | Whoever runs that server decides what the agent says it is |
 * | `NAME_BELONGS_TO_ISSUER` | Whoever gave the agent its name decides whether it moves |
 * | `SECOND_AGENT` | The NFT has more than one agent |
 * | `NOT_COMPLETE` | Something could not be read |
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type WarningCode =
  | "ALLOWANCES_OPEN"
  | "FILE_HOSTED_BY_SELLER"
  | "LOCKED_AFTER_SALE"
  | "NAME_BELONGS_TO_ISSUER"
  | "NOT_COMPLETE"
  | "PAYMENT_ADDRESS_STAYS"
  | "SECOND_AGENT"
  | "WALLET_NOT_FULLY_LOCKED"
  | "WALLET_NOT_LOCKED"

/**
 * Something a buyer should know before they pay.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Warning {
  /** Stable, unlike the message: what an app tells warnings apart by. */
  readonly code: WarningCode
  readonly message: string
}

/**
 * What comes with an NFT and what does not, at one block.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Report {
  readonly nft: Nft.Nft
  /** The block all of it was read at. The next one can be different. */
  readonly blockNumber: bigint
  /** Who holds the NFT. */
  readonly holder: Address
  /** The NFT's agents, the newest first. All of them come with it. */
  readonly agentIds: ReadonlyArray<bigint>
  /** What is in the NFT's wallet, of what you asked for. `Sale.buy` takes this as `expect`. */
  readonly comesWith: {
    readonly native: bigint
    readonly tokens: ReadonlyArray<{ readonly token: Address; readonly amount: bigint }>
    readonly nfts: ReadonlyArray<{ readonly address: Address; readonly tokenId: bigint }>
  }
  /** The NFT's wallet, which comes with it too. */
  readonly wallet: {
    readonly address: Address
    /** When its lock ends, or `null` when it is not locked. */
    readonly lockedUntil: Date | null
    /** Who may take from it. A sale does not change that. */
    readonly exposure: NftWallet.Exposure
  }
  /** What others decide after the sale, until the buyer changes it. */
  readonly staysWithSeller: {
    /** Where the NFT's agents are paid, when that is not the NFT's own wallet. */
    readonly paymentAddresses: ReadonlyArray<Address>
    /** The agent's file, when it is on a server whose owner can change it, or `null`. */
    readonly fileUrl: string | null
    /** The servers its file names. */
    readonly endpoints: Endpoints.Endpoints
    /** Its confirmed ENS name, or `null`. */
    readonly name: string | null
  }
  readonly warnings: ReadonlyArray<Warning>
}

/**
 * Types of `Sale.getReport`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getReport {
  /**
   * What `Sale.getReport` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    /**
     * The ERC-20 tokens to look for in the NFT's wallet, such as USDC. Others can be in it, and the report does not say so.
     *
     * @default none
     */
    readonly tokens?: ReadonlyArray<Address> | undefined
    /**
     * The ERC-721 NFTs to look for in the NFT's wallet.
     *
     * @default none
     */
    readonly nfts?: ReadonlyArray<{ readonly address: Address; readonly tokenId: bigint }> | undefined
    /**
     * The block to look for allowances from, when you know that the NFT's wallet is not older. It saves requests.
     *
     * @default 0
     */
    readonly fromBlock?: bigint | undefined
  }

  /**
   * Options for `Sale.getReport`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Sale.getReport` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | IndexerError.IndexerError
    | InputError.InputError
}

/**
 * Reads what a buyer of the NFT gets and what stays with the seller, with a warning for each risk. Show it before the buyer
 * pays.
 *
 * **Details**
 *
 * - Everything is read at one block. The agent's file and its name are read as they are now.
 * - Allowances are found as `NftWallet.getExposure` finds them, so most public RPCs give a report that is not complete.
 * - The agent's file and name can fail to load. The report says so and has the rest.
 *
 * **Gotchas**
 *
 * - **A report promises nothing.** Unless the NFT's wallet is locked, the seller can empty it a second later. `Sale.buy` with
 *   `expect` undoes the purchase when they did.
 * - The text in the agent's file and its name are the seller's words.
 *
 * **Example** (Showing a buyer what they get)
 *
 * ```ts
 * import { getReport } from "@awakened-fun/sdk/Sale"
 *
 * const { comesWith, warnings } = await getReport(awakened, { nft, tokens: [usdc] })
 * for (const { message } of warnings) console.warn(message)
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getReport = (awakened: Awakened.Awakened, options: getReport.Options): Promise<Report> =>
  run(reporting.getReport(awakened, options), options)

/**
 * Types of `Sale.reset`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace reset {
  /**
   * Options for `Sale.reset`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    /**
     * A file of your own for the NFT's newest agent.
     *
     * @default the last holder's stays
     */
    readonly fileUrl?: string | undefined
    /**
     * The block to look for allowances from, when you know that the NFT's wallet is not older. It saves requests.
     *
     * @default 0
     */
    readonly fromBlock?: bigint | undefined
  }

  /**
   * What planning `Sale.reset` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = getReport.ErrorType
}

/**
 * Removes what the last holder left on an agent, for somebody who got the NFT without `Sale.buy`.
 *
 * **Details**
 *
 * - It stops the payments of each of the NFT's agents, with `unsetAgentWallet` on the ERC-8217 adapter. Payments into the NFT's
 *   own wallet stay.
 * - It closes what others may take from the NFT's wallet: `approve` with 0 and `setApprovalForAll` with `false`, through
 *   `execute` on the ERC-6551 account.
 * - `fileUrl` changes the file, with `setAgentURI` on the adapter.
 * - With nothing to remove, it sends no transaction.
 * - To be paid, send `Payments.set` with it in one batch. A name depends on who gave it: ask your issuer.
 *
 * **Gotchas**
 *
 * - While the NFT's wallet is locked, its allowances stay. The plan has the warning `ALLOWANCES_STAY` then, and also when the RPC
 *   does not show the whole history. Send it again later.
 * - The agent's metadata stays. Delegates and accounts the last holder let in lost their access with the sale.
 *
 * **Example** (Making a bought agent yours)
 *
 * ```ts
 * import { Payments, Write } from "@awakened-fun/sdk"
 * import { reset } from "@awakened-fun/sdk/Sale"
 *
 * await Write.send(awakened, [reset({ nft, fileUrl }), Payments.set({ nft })])
 * ```
 *
 * @see getReport
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const reset: (options: reset.Options) => Write.Write<void, reset.ErrorType> = resetting.reset
