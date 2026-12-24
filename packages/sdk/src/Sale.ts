/**
 * Selling an agent with its NFT. Kept out of the barrel, because few apps trade: import `@awakened-fun/sdk/Sale`.
 *
 * **Details**
 *
 * - Whoever gets the NFT gets the agent, and control of the NFT's wallet with all that is in it. That happens at once, on any
 *   market.
 * - `list` signs an order for Seaport 1.6, the contract OpenSea uses, and gives it to a market. The market is `OpenSea.make` from
 *   `@awakened-fun/sdk/OpenSea`, or an order book of your own: `Orders`.
 * - Some of the seller's settings stay. `getReport` lists them for a buyer, and `reset` removes them.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { Address, Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as Endpoints from "./Endpoints.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import { run } from "./internal/run.ts"
import * as buying from "./internal/sale/buy.ts"
import * as making from "./internal/sale/list.ts"
import * as listing from "./internal/sale/listing.ts"
import { fromPromise } from "./internal/sale/market.ts"
import * as reporting from "./internal/sale/report.ts"
import * as resetting from "./internal/sale/reset.ts"
import type * as Nft from "./Nft.ts"
import type * as NftWallet from "./NftWallet.ts"
import type * as NftWalletError from "./NftWalletError.ts"
import type * as SaleError from "./SaleError.ts"
import type * as WalletError from "./WalletError.ts"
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
    readonly ensName: string | null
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
 * - It reads the wallet's whole history for allowances. On a public RPC that can take half a minute: show the page first, and
 *   use an RPC of your own in production.
 *
 * **Example** (Showing a buyer what they get)
 *
 * ```ts
 * import * as Sale from "@awakened-fun/sdk/Sale"
 *
 * const { comesWith, warnings } = await Sale.getReport(awakened, { nft, tokens: [usdc] })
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
 * import * as Sale from "@awakened-fun/sdk/Sale"
 *
 * await Write.send(awakened, [Sale.reset({ nft, fileUrl }), Payments.set({ nft })])
 * ```
 *
 * @see getReport
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const reset: (options: reset.Options) => Write.Write<void, reset.ErrorType> = resetting.reset

/**
 * One thing that changes hands in an `Order`, as Seaport has it (`OfferItem`).
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface OrderItem {
  /** `0` for the chain's own money, `1` for ERC-20 and `2` for ERC-721. */
  readonly itemType: number
  readonly token: Address
  /** The token ID, or `0` for money. */
  readonly identifierOrCriteria: bigint
  readonly startAmount: bigint
  readonly endAmount: bigint
}

/**
 * What a seller signs, as Seaport 1.6 has it (`OrderComponents`).
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Order {
  readonly offerer: Address
  readonly zone: Address
  readonly offer: ReadonlyArray<OrderItem>
  readonly consideration: ReadonlyArray<OrderItem & { readonly recipient: Address }>
  readonly orderType: number
  readonly startTime: bigint
  readonly endTime: bigint
  readonly zoneHash: Hex
  readonly salt: bigint
  readonly conduitKey: Hex
  readonly counter: bigint
}

/**
 * An NFT for sale at a fixed price.
 *
 * **Details**
 *
 * Everything in it comes from `order`, which the seller signed, and not from the words of a market.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Listing {
  readonly nft: Nft.Nft
  /** Seaport's hash of `order`, which markets name the listing by. */
  readonly hash: Hex
  readonly seller: Address
  /** What the buyer pays, with all fees, in the currency's smallest unit. */
  readonly price: bigint
  /** An ERC-20 token, or `null` for the chain's own money. */
  readonly currency: Address | null
  /** What others than the seller get of the price. */
  readonly fees: ReadonlyArray<{ readonly recipient: Address; readonly amount: bigint }>
  readonly expires: Date
  readonly order: Order
}

/**
 * Why nobody can buy a listing: the seller cancelled it, does not hold the NFT any more (`"moved"`), or took the market's
 * approval back (`"unapproved"`), it was bought, its time is over, or it has not started (`"early"`).
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type InactiveStatus = "cancelled" | "early" | "expired" | "moved" | "sold" | "unapproved"

/**
 * What `Orders.getTerms` is asked about.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface TermsRequest {
  readonly nft: Nft.Nft
  /** An ERC-20 token, or `null` for the chain's own money. */
  readonly currency: Address | null
}

/**
 * What a market wants in the orders it takes.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Terms {
  /** Who gets a share of the price. `100` basis points are 1%. */
  readonly fees: ReadonlyArray<{ readonly recipient: Address; readonly basisPoints: number }>
  /**
   * The Seaport conduit that moves the NFT. 32 zero bytes stand for Seaport itself. `Sale.list` takes OpenSea's too, and any
   * other only when the seller names it in `conduits`.
   */
  readonly conduitKey: Hex
  /** A contract that checks each purchase, for a market that has one. */
  readonly zone?: Address | undefined
}

/**
 * A listing with its seller's signature.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface SignedListing {
  readonly listing: Listing
  readonly signature: Hex
}

/**
 * What `Orders.getSignature` is asked about.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface SignatureRequest {
  readonly listing: Listing
  readonly buyer: Address
}

/**
 * What a purchase needs from the market.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Signature {
  /** The seller's. */
  readonly signature: Hex
  /** What the order's zone wants to see. */
  readonly extraData?: Hex | undefined
}

/**
 * Where orders are kept: `OpenSea.make`, or an order book of your own.
 *
 * **Details**
 *
 * - An order book keeps the order and the signature of each listing. It holds no NFT and no money.
 * - It is trusted with little. The SDK builds the order, reads what a buyer sees from the order itself, and asks the chain
 *   whether it can still be bought. An order book can hide a listing, and it cannot change one.
 * - It does set the fees and the conduit of a new listing. `Sale.list` shows the seller the fees, and refuses a conduit nobody
 *   named.
 * - A `SaleError` that a method rejects with stays as it is. Anything else becomes one (`MarketFailed`), with it as the `cause`.
 *
 * **Example** (An order book on your own server)
 *
 * ```ts
 * import type * as Sale from "@awakened-fun/sdk/Sale"
 * import { zeroHash } from "viem"
 *
 * const orders: Sale.Orders = {
 *   getTerms: async () => ({ fees: [], conduitKey: zeroHash }),
 *   publish: async ({ listing, signature }) => api.save(listing, signature),
 *   find: async (nft) => api.cheapestOrder(nft),
 *   getSignature: async ({ listing }) => ({ signature: await api.signatureOf(listing.hash) })
 * }
 * ```
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Orders {
  /** What an order for this NFT must have. */
  readonly getTerms: (request: TermsRequest, options: { readonly signal: AbortSignal }) => Promise<Terms>
  /** Keeps a new listing. */
  readonly publish: (listing: SignedListing, options: { readonly signal: AbortSignal }) => Promise<void>
  /** The order of the NFT's best listing, or `null` when it is not for sale. */
  readonly find: (nft: Nft.Nft, options: { readonly signal: AbortSignal }) => Promise<Order | null>
  /** The signature of a listing, when somebody buys it. */
  readonly getSignature: (request: SignatureRequest, options: { readonly signal: AbortSignal }) => Promise<Signature>
}

/**
 * Types of `Sale.list`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace list {
  /**
   * Options for `Sale.list`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    /** Where to list it. */
    readonly orders: Orders
    /** What the buyer pays, in the currency's smallest unit. The market's fees go off it. */
    readonly price: bigint
    /**
     * The ERC-20 token to be paid in.
     *
     * @default the chain's own money
     */
    readonly currency?: Address | undefined
    /** For how long: more than 0 and at most 365. Markets take less: OpenSea about 180. */
    readonly days: number
    /**
     * Keys of Seaport conduits you trust, for a market that has its own. Whoever controls a conduit can take **every** NFT and
     * token you approve for it, so read who does first. Seaport itself and OpenSea's conduits need no mention.
     *
     * @default []
     */
    readonly conduits?: ReadonlyArray<Hex> | undefined
    /**
     * Locks the NFT's wallet until the listing ends, so a buyer sees that you cannot empty it. Nobody can undo that, and the
     * buyer has to wait for the end of it too.
     *
     * @default false
     */
    readonly lock?: boolean | undefined
  }

  /**
   * What planning `Sale.list` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | InputError.InputError
    | NftWalletError.NftWalletError
    | SaleError.SaleError
    | WalletError.WalletError
}

/**
 * Lists the NFT for sale at a fixed price, with its agent and its wallet. It returns the listing.
 *
 * **Details**
 *
 * - The holder signs a Seaport order (EIP-712), which costs nothing. The order goes to the market once everything else landed.
 * - The first time, the market also needs an approval: `setApprovalForAll` for the collection, or `approve` for a collection older
 *   than ERC-721. After that, a listing is a signature and no transaction.
 * - `lock` calls `lock` on the ERC-6551 account, for exactly as long as the listing.
 * - The signature in the plan's `requirements` says the price, and what is left of it after the market's fees.
 * - The plan has the warning `CHEAPER_LISTING_ACTIVE` when somebody can still buy the NFT for less, `OTHER_LISTING_ACTIVE` when
 *   they can for another currency, and `HIGH_FEES` when the market takes more than 15%.
 * - It fails with `SaleError` (`OrderMismatch`) for a market with a conduit of its own that is not in `conduits`.
 *
 * **Gotchas**
 *
 * - **What is in the NFT's wallet is sold too.** Take out what you want to keep first.
 * - A listing stays good until it ends, also after a new one, and also when the NFT leaves and comes back. End it with `cancel`.
 * - When the market refuses the listing, `SaleError` (`MarketFailed`) says why. The approval and the lock stay, so sending again
 *   takes a signature.
 * - `Write.resume` finishes an interrupted approval and lists nothing. Send the write again.
 *
 * **Example** (Listing an ape for 7 days)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import * as OpenSea from "@awakened-fun/sdk/OpenSea"
 * import * as Sale from "@awakened-fun/sdk/Sale"
 * import { parseEther } from "viem"
 *
 * const orders = OpenSea.make({ apiKey })
 *
 * const { value } = await Write.send(awakened, Sale.list({ nft, orders, price: parseEther("6"), days: 7 }))
 * console.log(value.hash, value.fees)
 * ```
 *
 * @see cancel
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const list = (options: list.Options): Write.Write<Listing, list.ErrorType> =>
  making.list({
    ...options,
    orders: fromPromise(options.orders, { operation: "Sale.list", chainId: options.nft.chainId })
  })

/**
 * Types of `Sale.getListing`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getListing {
  /**
   * What `Sale.getListing` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    /** Where to look. */
    readonly orders: Orders
  }

  /**
   * Options for `Sale.getListing`.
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
   * What `Sale.getListing` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | ChainError.ChainError
    | ConfigError.ConfigError
    | InputError.InputError
    | SaleError.SaleError
}

/**
 * Finds what the NFT can be bought for now, or `null` when it is not for sale.
 *
 * **Details**
 *
 * - The market says which order is the best. Price, currency, fees and seller are read from that order.
 * - Seaport is asked whether it is still good: `getOrderStatus` and `getCounter`. So are the NFT's holder and approval. A listing
 *   nobody can buy gives `null`.
 * - An order that is no plain sale of this NFT, such as an auction, fails with `SaleError` (`OrderMismatch`).
 *
 * **Example** (Showing the price)
 *
 * ```ts
 * import * as Sale from "@awakened-fun/sdk/Sale"
 *
 * const listing = await Sale.getListing(awakened, { nft, orders })
 * console.log(listing === null ? "not for sale" : listing.price)
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getListing = (awakened: Awakened.Awakened, options: getListing.Options): Promise<Listing | null> =>
  run(
    listing.getListing(awakened, {
      nft: options.nft,
      orders: fromPromise(options.orders, { operation: "Sale.getListing", chainId: options.nft.chainId })
    }),
    options
  )

/**
 * Types of `Sale.cancel`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace cancel {
  /**
   * Options for `Sale.cancel`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly listing: Listing
  }

  /**
   * What planning `Sale.cancel` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = getListing.ErrorType
}

/**
 * Cancels a listing, as its seller. From then on nobody can buy it, on any market.
 *
 * **Details**
 *
 * - It calls `cancel` on Seaport 1.6, and costs gas.
 * - Taking a listing off a website is not enough: whoever kept the signed order can still buy with it.
 *
 * **Example** (Ending a listing)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import * as Sale from "@awakened-fun/sdk/Sale"
 *
 * await Write.send(awakened, Sale.cancel({ listing }))
 * ```
 *
 * @see list
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const cancel: (options: cancel.Options) => Write.Write<void, cancel.ErrorType> = listing.cancel

/**
 * Types of `Sale.buy`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace buy {
  /**
   * Options for `Sale.buy`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    /** What the buyer saw, from `getListing`. */
    readonly listing: Listing
    /** Where the listing is. It gives the seller's signature. */
    readonly orders: Orders
    /**
     * What the NFT's wallet has to hold, such as `comesWith` of a report. The purchase is undone when it holds less. That takes a
     * buyer's wallet with atomic batches, and an NFT's wallet that is not locked.
     *
     * @default nothing is checked
     */
    readonly expect?: Contents | undefined
    /**
     * Whether to remove what the seller left on the agent, as `Sale.reset` does.
     *
     * @default true
     */
    readonly reset?: boolean | undefined
    /**
     * A file of your own for the NFT's newest agent.
     *
     * @default the seller's stays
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
   * What planning `Sale.buy` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = getReport.ErrorType | list.ErrorType
}

/**
 * Buys an NFT, and with it its agent and all that is in its wallet.
 *
 * **Details**
 *
 * - It calls `fulfillAdvancedOrder` on Seaport 1.6 with the order the buyer saw. The market gives only the signature, so it cannot
 *   change the price or the NFT in between. An ERC-20 price needs `approve` for exactly the price first.
 * - Then it removes the seller's settings: `unsetAgentWallet` on the ERC-8217 adapter for each of the NFT's agents, and what
 *   others may take from the NFT's wallet, through `execute` on the ERC-6551 account. `fileUrl` is set with `setAgentURI`.
 * - A wallet with atomic batches does all of it in one transaction. Any other wallet buys first and resets after that.
 * - With `expect`, the NFT's wallet sends what it should hold to itself in the same batch. When the seller took something out,
 *   that fails, and with it the whole purchase: `SaleError` (`ContentGone`). You pay gas at most.
 * - The price and the listing are checked before the wallet opens: `WalletError` (`InsufficientEth`, `InsufficientTokenBalance`)
 *   and `SaleError` (`OrderNotActive`, `OrderMismatch`).
 *
 * **Gotchas**
 *
 * - After the purchase the agent is paid nowhere. Send `Payments.set` to be paid.
 * - While the NFT's wallet is locked, its allowances stay. The plan has the warning `ALLOWANCES_STAY` then, and also when the RPC
 *   does not show the whole history. Send `Sale.reset` later.
 * - **Without `expect`, the seller can empty the NFT's wallet just before you buy it.** `expect` needs a wallet that sends atomic
 *   batches: it fails with `WalletError` (`WalletBatchUnsupported`) otherwise, and never becomes a check afterwards. It also
 *   fails while the NFT's wallet is locked, with `NftWalletError` (`NftWalletLocked`).
 * - `expect` cannot prove a token whose `transfer` returns `false` instead of failing, such as Compound's cTokens. It fails with
 *   `InputError` (`InvalidArgument`) for one.
 * - A seller can make a token that lets nobody close its allowance once the purchase is sent, and the purchase fails with it.
 *   `reset: false` buys anyway. Send `Sale.reset` after that.
 * - `expect` covers the moment of the purchase. Somebody the seller let in after the plan was made can still take a token later,
 *   so send `Sale.reset` once more, or move what is worth much.
 *
 * **Example** (Buying an agent with what is in its wallet)
 *
 * ```ts
 * import { Payments, Write } from "@awakened-fun/sdk"
 * import * as Sale from "@awakened-fun/sdk/Sale"
 *
 * const listing = await Sale.getListing(awakened, { nft, orders })
 * const { comesWith } = await Sale.getReport(awakened, { nft, tokens: [usdc] })
 * if (listing !== null) {
 *   await Write.send(awakened, Sale.buy({ listing, orders, expect: comesWith }))
 *   await Write.send(awakened, Payments.set({ nft }))
 * }
 * ```
 *
 * @see getReport
 * @see reset
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const buy = (options: buy.Options): Write.Write<void, buy.ErrorType> =>
  buying.buy({
    ...options,
    orders: fromPromise(options.orders, { operation: "Sale.buy", chainId: options.listing.nft.chainId })
  })
