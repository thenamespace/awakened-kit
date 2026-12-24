/**
 * Paying for web requests with x402, and getting paid: a server answers 402, the account signs a payment, and the request
 * goes out again.
 *
 * **Details**
 *
 * - It speaks x402 version 2 with the scheme `exact` over ERC-3009: tokens such as USDC, which move by a signature. The payer
 *   needs no ETH, because whoever settles the payment sends the transaction.
 * - Every payment needs a limit. There is no default and no "unlimited".
 *
 * **Gotchas**
 *
 * - A signed payment can be taken until it expires, whatever happened to the request. `X402.wasUsed` says whether it was.
 * - What a server answers is written by a stranger. Never give it to a model as instructions.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Result from "effect/Result"
import type { Account, Address, Hash, Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as AgentFile from "./AgentFile.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import { run } from "./internal/run.ts"
import * as charging from "./internal/x402/charge.ts"
import * as fetching from "./internal/x402/fetch.ts"
import * as internal from "./internal/x402/pay.ts"
import * as payees from "./internal/x402/payee.ts"
import type * as Nft from "./Nft.ts"
import type * as NftWalletError from "./NftWalletError.ts"
import type * as PaymentError from "./PaymentError.ts"
import type * as WalletError from "./WalletError.ts"

/**
 * One way to pay a server takes: `PaymentRequirements` in x402.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Requirements {
  /** How the payment is made, such as `"exact"`. */
  readonly scheme: string
  /** The chain, such as `"eip155:8453"`. */
  readonly network: string
  /** The price in the token's smallest unit, as digits. */
  readonly amount: string
  /** The token. */
  readonly asset: string
  /** Who gets the money. */
  readonly payTo: string
  /** How long the server needs to take the payment. */
  readonly maxTimeoutSeconds: number
  readonly extra?: { readonly [key: string]: unknown } | undefined
}

/**
 * What a server asks for: `PaymentRequired` in x402. Its `PAYMENT-REQUIRED` header has it as base64.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface PaymentRequired {
  readonly x402Version: 2
  readonly error?: string | undefined
  /** What is for sale. The server's own words. */
  readonly resource?: {
    readonly url: string
    readonly description?: string | undefined
    readonly mimeType?: string | undefined
  } | undefined
  /** Every way to pay, the one the server likes best first. */
  readonly accepts: ReadonlyArray<Requirements>
  readonly extensions?: { readonly [key: string]: unknown } | undefined
}

/**
 * A payment as a server gets it: `PaymentPayload` in x402. The `PAYMENT-SIGNATURE` header has it as base64.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface PaymentPayload {
  readonly x402Version: 2
  readonly resource?: PaymentRequired["resource"]
  /** The way to pay that was chosen, as the server wrote it. */
  readonly accepted: Requirements
  readonly payload: {
    readonly signature: Hex
    /** The transfer that was signed (ERC-3009), with numbers as digits and times in seconds. */
    readonly authorization: {
      readonly from: Address
      readonly to: Address
      readonly value: string
      readonly validAfter: string
      readonly validBefore: string
      readonly nonce: Hex
    }
  }
  readonly extensions?: PaymentRequired["extensions"]
}

/**
 * The most a payment may cost, and in which token. The SDK pays with no other token.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Limit {
  /** Such as USDC, which moves by a signature (ERC-3009). */
  readonly token: Address
  /** In the token's smallest unit: `100_000n` is 0.10 USDC. */
  readonly amount: bigint
  /**
   * The token's chain.
   *
   * @default the client's chain
   */
  readonly chainId?: number | undefined
}

/**
 * A payment the account signed.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Payment {
  readonly chainId: number
  readonly token: Address
  readonly payer: Address
  readonly payTo: Address
  readonly amount: bigint
  /** The payment's number, for `X402.wasUsed`. */
  readonly nonce: Hex
  /** From when on it cannot be taken. */
  readonly expires: Date
}

/**
 * A payment to send with your own HTTP client.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface SignedPayment {
  /** The value of the `PAYMENT-SIGNATURE` header. */
  readonly header: string
  /** The same as an object, for a transport without headers such as MCP. */
  readonly payload: PaymentPayload
  readonly payment: Payment
}

/**
 * An agent, by its ID in ERC-8004's registry on a chain.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Agent {
  readonly chainId: number
  readonly agentId: bigint
}

/**
 * Who a payment goes to, in the words of ERC-8478.
 *
 * **Details**
 *
 * - `"verified-wallet"`: the agent's payment address.
 * - `"verified-delegation"`: an address the agent's payment address signed for.
 * - `"mismatch"`: somebody else.
 * - `"invalid-delegation"`: an address the agent did sign for, but `delegationRule` does not hold.
 * - `"endpoint-unlisted"`: the agent's file does not have this server.
 * - `"no-agent-wallet"`: the agent has no payment address. With `"owner-only"`, the money would go to the owner of its ID.
 * - `"no-identity"`: the server names no agent, or none in the registry the SDK knows.
 * - `"not-read"`: it is not known. `notRead` says what did not answer.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type PayeeOutcome =
  | "verified-wallet"
  | "verified-delegation"
  | "mismatch"
  | "invalid-delegation"
  | "endpoint-unlisted"
  | "owner-only"
  | "no-agent-wallet"
  | "no-identity"
  | "not-read"

/**
 * The rules a delegation has to keep, in ERC-8478's order.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type DelegationRule =
  | "identity"
  | "agent-wallet"
  | "wallet-set-at"
  | "window"
  | "network"
  | "pay-to"
  | "asset"
  | "origin"
  | "not-declared"
  | "signature"

/**
 * What did not answer when the outcome is `"not-read"`.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type UnreadPart = "registry" | "registration-file" | "code" | "wallet-event" | "signature"

/**
 * What a check of the payee found (ERC-8478).
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface PayeeCheck {
  /** Pay on `"verified-wallet"` and `"verified-delegation"`. */
  readonly outcome: PayeeOutcome
  /** The agent that was checked, or `null` when there is none. */
  readonly agent: Agent | null
  /** The block of the registry's chain it was read at. */
  readonly blockNumber: bigint | null
  /** The agent's payment address. */
  readonly agentWallet: Address | null
  readonly network: string
  readonly payTo: string
  /**
   * Whether the payment address is the NFT holder's, or the NFT's own wallet. `false` often means that the NFT was sold and
   * the money still goes to the seller. `null` when the payee is not verified, or the agent has no single holder.
   */
  readonly isHolder: boolean | null
  /** The first rule that does not hold, for `"invalid-delegation"`. */
  readonly delegationRule: DelegationRule | null
  /** What did not answer, for `"not-read"`. */
  readonly notRead: UnreadPart | null
  /** `"payee-not-declared"`: the agent's file lists payees, and not this one. */
  readonly notes: ReadonlyArray<"payee-not-declared">
}

/**
 * The payment address's permission to pay an agent somewhere else (ERC-8478).
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Delegation {
  /** What was signed. Numbers are digits, and times are in seconds. */
  readonly message: {
    readonly chainId: string
    readonly registry: Address
    readonly agentId: string
    readonly agentWallet: Address
    /** The block in which `agentWallet` became the payment address. */
    readonly walletSetAt: string
    readonly network: string
    readonly payTo: string
    readonly asset: string
    readonly origin: string
    readonly validAfter: string
    readonly validUntil: string
    readonly nonce: Hex
  }
  readonly signature: Hex
}

/**
 * A payment a server took.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Receipt extends Payment {
  /** The transaction the server names, or `null` when it names none. The SDK does not look it up. */
  readonly transaction: Hash | null
  /** Who got the money. */
  readonly payee: PayeeCheck
}

/**
 * What a server answered, and what it cost.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Paid {
  readonly response: Response
  /** `null` when the server asked for no money. */
  readonly receipt: Receipt | null
}

/**
 * Why a way to pay was left out.
 *
 * **Details**
 *
 * - `"scheme"`, `"method"`: it is not `exact` over ERC-3009.
 * - `"network"`, `"token"`: it is another chain or token than the limit's.
 * - `"over-limit"`: it costs more than the limit.
 * - `"payee"`: the money would go to the contract that holds the IDs of agents, and be lost.
 * - `"malformed"`: it is not written as x402 says.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type SkipReason = "scheme" | "method" | "network" | "token" | "over-limit" | "payee" | "malformed"

/**
 * A way to pay that was left out.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface SkippedOption {
  /** As the server wrote it: `Requirements`, or anything when it is malformed. */
  readonly requirements: unknown
  readonly reason: SkipReason
}

/**
 * Types of `X402.pay`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace pay {
  /**
   * What `X402.pay` signs.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /** What the server asks for: its `PAYMENT-REQUIRED` header, or the object itself. */
    readonly required: string | PaymentRequired
    /** The most it may cost. */
    readonly limit: Limit
    /**
     * The NFT whose wallet pays, once it exists. Its holder signs. This is experimental: USDC and the facilitator of x402.org
     * take such a payment, but a facilitator can refuse a payer that is a contract.
     *
     * @default the account pays
     */
    readonly payer?: Nft.Nft | undefined
    /**
     * Who signs, and pays unless `payer` does.
     *
     * @default the client's account
     */
    readonly account?: Account | Address | undefined
  }

  /**
   * Options for `X402.pay`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the call: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `X402.pay` fails with.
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
    | PaymentError.PaymentError
    | WalletError.WalletError
}

/**
 * Signs a payment a server asks for and sends nothing: put `header` into your own request.
 *
 * **When to use**
 *
 * Use when your app has an HTTP client of its own, or pays over another transport such as MCP. `X402.fetch` does it all.
 *
 * **Details**
 *
 * - It takes the first way to pay within the limit, and rejects with `PaymentError` when there is none.
 * - It signs `TransferWithAuthorization` of the token (ERC-3009), after it compared the token's name with the contract and
 *   the price with what the payer has.
 * - The payment expires after what the server asks for, and after 10 minutes at most.
 *
 * **Gotchas**
 *
 * Call it once for each request you want to pay for. Every call signs another payment.
 *
 * **Example** (Paying with your own HTTP client)
 *
 * ```ts
 * import { X402 } from "@awakened-fun/sdk"
 *
 * const { header } = await X402.pay(awakened, {
 *   required: response.headers.get("PAYMENT-REQUIRED") ?? "",
 *   limit: { token: usdc, amount: 100_000n }
 * })
 * const paid = await http.get(url, { headers: { "PAYMENT-SIGNATURE": header } })
 * ```
 *
 * @see fetch
 * @stability unstable
 * @category payments
 * @since 0.1.0
 */
export const pay = (awakened: Awakened.Awakened, options: pay.Options): Promise<SignedPayment> =>
  run(internal.pay(awakened, options), options)

/**
 * Types of `X402.fetch`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace fetch {
  /**
   * What `X402.fetch` asks for.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /** An `https:` URL, or one on `localhost`. */
    readonly url: string
    /** The request, as `fetch` takes it. Its body may be sent twice, so it is no stream. */
    readonly init?: Omit<RequestInit, "redirect" | "signal"> | undefined
    /** The most it may cost. */
    readonly limit: Limit
    /**
     * Who may be paid: `"any"` server, one whose payee is `"verified"` as an agent's, or this one agent.
     *
     * @default "any"
     */
    readonly payee?: "any" | "verified" | Agent | undefined
    /**
     * The NFT whose wallet pays, once it exists. Its holder signs. This is experimental: USDC and the facilitator of x402.org
     * take such a payment, but a facilitator can refuse a payer that is a contract.
     *
     * @default the account pays
     */
    readonly payer?: Nft.Nft | undefined
    /**
     * Who signs, and pays unless `payer` does.
     *
     * @default the client's account
     */
    readonly account?: Account | Address | undefined
  }

  /**
   * Options for `X402.fetch`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the call: it rejects with `signal.reason` and stops its requests. A payment that was sent stays valid. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `X402.fetch` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = pay.ErrorType
}

/**
 * Fetches a URL, and pays when the server asks for no more than the limit.
 *
 * **Details**
 *
 * - A server that answers anything but 402 costs nothing, and `receipt` is `null`.
 * - It pays once. When the answer to a paid request is lost, it rejects with `PaymentError` (`PaymentUnclear`): ask
 *   `X402.wasUsed` before you try again. A refused payment is `PaymentRefused`.
 * - It uses the client's `fetch`, and `X402.pay` for the payment.
 *
 * **Gotchas**
 *
 * - An answer such as 500 after a payment is returned, with a receipt. `transaction` says whether the server took the money.
 * - It pays no server it was redirected to. The error names the URL to ask.
 * - `payee: "verified"` says that the money goes to the agent the server names. Anybody can register an agent, so it does not
 *   say that the agent is honest. Name the agent when you know it.
 *
 * **Example** (Buying one answer for up to 0.10 USDC)
 *
 * ```ts
 * import { X402 } from "@awakened-fun/sdk"
 *
 * const { response, receipt } = await X402.fetch(awakened, {
 *   url: "https://api.example.com/premium-data",
 *   limit: { token: usdc, amount: 100_000n }
 * })
 * ```
 *
 * @see pay
 * @stability unstable
 * @category payments
 * @since 0.1.0
 */
export const fetch = (awakened: Awakened.Awakened, options: fetch.Options): Promise<Paid> =>
  run(fetching.fetch(awakened, options), options)

/**
 * Types of `X402.verifyPayee`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace verifyPayee {
  /**
   * What `X402.verifyPayee` checks.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /** The way to pay you would take. */
    readonly requirements: Requirements
    /** The URL you pay for. */
    readonly url: string
    /**
     * The agent you mean to pay.
     *
     * @default the one the server names
     */
    readonly agent?: Agent | undefined
  }

  /**
   * Options for `X402.verifyPayee`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the check: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `X402.verifyPayee` fails with. A failed read is no failure: it is the outcome `"not-read"`.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = InputError.InputError
}

/**
 * Checks whether the money would go to the agent a server names, before you pay (ERC-8478).
 *
 * **Details**
 *
 * - It reads the agent's owner, file and payment address from ERC-8004's registry, all at one block.
 * - `X402.fetch` does it too, and pays only a verified payee with `payee: "verified"`.
 *
 * **Gotchas**
 *
 * - After a sale the payment address is still the seller's until the new holder changes it. `isHolder` is `false` then.
 * - It says where the money goes, not whether the agent is honest.
 *
 * **Example** (Checking before you pay)
 *
 * ```ts
 * import { X402 } from "@awakened-fun/sdk"
 *
 * const { isHolder, outcome } = await X402.verifyPayee(awakened, { requirements, url })
 * ```
 *
 * @see fetch
 * @stability experimental
 * @category payments
 * @since 0.1.0
 */
export const verifyPayee = (awakened: Awakened.Awakened, options: verifyPayee.Options): Promise<PayeeCheck> =>
  run(payees.verifyPayee(awakened, options), options)

/**
 * What something costs.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Price {
  /** Such as USDC, which moves by a signature (ERC-3009). */
  readonly token: Address
  /** In the token's smallest unit: `100_000n` is 0.10 USDC. */
  readonly amount: bigint
  /**
   * The token's chain.
   *
   * @default the client's chain
   */
  readonly chainId?: number | undefined
}

/**
 * What a server answers with status 402.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Charge {
  /** The value of the `PAYMENT-REQUIRED` header. */
  readonly header: string
  /** The same as an object. A facilitator takes `accepts[0]` as its `paymentRequirements`. */
  readonly required: PaymentRequired
}

/**
 * Types of `X402.requirePayment`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace requirePayment {
  /**
   * What `X402.requirePayment` asks for.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /** What is for sale. */
    readonly url: string
    readonly price: Price
    /**
     * Who gets the money.
     *
     * @default the payment address of the NFT's agent, when that can be paid on the price's chain
     */
    readonly payTo?: Address | undefined
    /** The NFT whose agent sells. The answer names it, so payers can check it (ERC-8478). */
    readonly nft?: Nft.Nft | undefined
    /**
     * The agent, when you know its ID: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
    /** What `X402.delegatePayee` signed, when `payTo` is not the agent's payment address. */
    readonly delegation?: Delegation | undefined
    /** What is for sale, in words. */
    readonly description?: string | undefined
    /** The type of what is for sale, such as `"application/json"`. */
    readonly mimeType?: string | undefined
    /**
     * How long you need to take the payment.
     *
     * @default 60
     */
    readonly maxTimeoutSeconds?: number | undefined
  }

  /**
   * Options for `X402.requirePayment`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the call: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `X402.requirePayment` fails with.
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
    | PaymentError.PaymentError
}

/**
 * Makes the answer of a server that wants money: status 402 with this `header`.
 *
 * **Details**
 *
 * - It reads the token's name and version from the token. A payer signs them, and a wrong one is the common mistake.
 * - It answers once for all requests of the same price, so keep it.
 * - A facilitator takes the payment: send it the payer's `PAYMENT-SIGNATURE` and `required.accepts[0]`.
 *
 * **Gotchas**
 *
 * - Payers check that the agent's file has the server (`X402.verifyPayee`), and one can refuse to pay when it does not. Put
 *   `X402.toService` into `services`.
 * - Give `payTo` for a price on another chain than the NFT's when the agent is paid at a contract, such as the NFT's wallet. It
 *   has no wallet at that address there, so it fails with `InputError` (`InvalidArgument`) instead of asking for lost money.
 *
 * **Example** (Selling an answer)
 *
 * ```ts
 * import { X402 } from "@awakened-fun/sdk"
 *
 * const { header, required } = await X402.requirePayment(awakened, {
 *   url: "https://momo.example/answer",
 *   price: { token: usdc, amount: 10_000n },
 *   nft
 * })
 * const answer = new Response(null, { status: 402, headers: { "PAYMENT-REQUIRED": header } })
 * ```
 *
 * @stability unstable
 * @category selling
 * @since 0.1.0
 */
export const requirePayment = (awakened: Awakened.Awakened, options: requirePayment.Options): Promise<Charge> =>
  run(charging.requirePayment(awakened, options), options)

/**
 * Types of `X402.delegatePayee`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace delegatePayee {
  /**
   * What `X402.delegatePayee` signs.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /** The NFT whose agent sells. */
    readonly nft: Nft.Nft
    /**
     * The agent, when you know its ID: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
    /** Who may be paid instead of the agent's payment address. */
    readonly payTo: Address
    /** The only token it is for. */
    readonly token: Address
    /**
     * The token's chain.
     *
     * @default the NFT's chain
     */
    readonly chainId?: number | undefined
    /** The server that sells. The permission is for its whole domain. */
    readonly url: string
    /** When it ends, 90 days from now at most. */
    readonly expires: Date
    /**
     * Who signs: the agent's payment address, or the NFT's holder when that is the NFT's wallet.
     *
     * @default the client's account
     */
    readonly account?: Account | Address | undefined
  }

  /**
   * Options for `X402.delegatePayee`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the call: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `X402.delegatePayee` fails with.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | IndexerError.IndexerError
    | InputError.InputError
    | NftWalletError.NftWalletError
    | PaymentError.PaymentError
    | WalletError.WalletError
}

/**
 * Lets an agent be paid at another address, such as a treasury or on another chain (ERC-8478). The agent's payment address
 * signs it, and nothing is sent.
 *
 * **Details**
 *
 * - Pass the result to `X402.requirePayment`, and list the payee in the agent's file with `X402.toService`. It is worth
 *   nothing without the second.
 * - Changing the payment address ends every delegation, and taking a payee out of the file ends its own.
 *
 * **Gotchas**
 *
 * An NFT's wallet has one address on every chain and exists on one, so it needs this to be paid on another.
 *
 * **Example** (Being paid on Base)
 *
 * ```ts
 * import { X402 } from "@awakened-fun/sdk"
 *
 * const delegation = await X402.delegatePayee(awakened, {
 *   nft,
 *   payTo: treasury,
 *   token: usdcOnBase,
 *   chainId: 8453,
 *   url: "https://momo.example/answer",
 *   expires: new Date("2027-02-01")
 * })
 * ```
 *
 * @see requirePayment
 * @stability experimental
 * @category selling
 * @since 0.1.0
 */
export const delegatePayee = (awakened: Awakened.Awakened, options: delegatePayee.Options): Promise<Delegation> =>
  run(charging.delegatePayee(awakened, options), options)

/**
 * Types of `X402.toService`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace toService {
  /**
   * Options for `X402.toService`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    /** Where the agent sells. It stands for its whole domain. */
    readonly url: string
    /**
     * Who may be paid. A payee with a delegation has to be here.
     *
     * @default []
     */
    readonly payees?:
      | ReadonlyArray<{
        readonly chainId: number
        readonly payTo: Address
        readonly delegation?: Delegation | undefined
      }>
      | undefined
  }

  /**
   * What `X402.toService` throws.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = InputError.InputError
}

/**
 * Writes where an agent sells as a service of its file, for `AgentFile.make`. It throws `InputError` (`InvalidArgument`)
 * for a URL that is not `https:`.
 *
 * **Example** (A file that says where the agent sells)
 *
 * ```ts import.meta.vitest
 * import { AgentFile, X402 } from "@awakened-fun/sdk"
 *
 * const file = AgentFile.make({
 *   name: "Momo",
 *   description: "A bored ape that plays chess.",
 *   image: "https://example.com/momo.png",
 *   x402Support: true,
 *   services: [X402.toService({ url: "https://momo.example/answer" })]
 * })
 *
 * file.services // => [{ name: "x402", endpoint: "https://momo.example/answer" }]
 * ```
 *
 * @stability unstable
 * @category selling
 * @since 0.1.0
 */
export const toService = (options: toService.Options): AgentFile.Service =>
  Result.getOrThrow(charging.toService(options))

/**
 * Types of `X402.wasUsed`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace wasUsed {
  /**
   * What `X402.wasUsed` reads. A `Payment` has it all.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly token: Address
    readonly payer: Address
    readonly nonce: Hex
    /**
     * The token's chain.
     *
     * @default the client's chain
     */
    readonly chainId?: number | undefined
  }

  /**
   * Options for `X402.wasUsed`.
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
   * What `X402.wasUsed` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = ChainError.ChainError | ConfigError.ConfigError | InputError.InputError
}

/**
 * Reads whether somebody took a payment.
 *
 * **Details**
 *
 * It calls `authorizationState` on the token (ERC-3009).
 *
 * **Gotchas**
 *
 * - `false` can still become `true` until the payment expires, by the chain's clock. Wait until the newest block is later than
 *   `expires` before you pay again: a device's own clock can be wrong.
 * - Pass `chainId` for a payment on another chain than the client's. A `PaymentError` has it.
 *
 * **Example** (After a lost connection)
 *
 * ```ts
 * import { PaymentError, X402 } from "@awakened-fun/sdk"
 *
 * if (PaymentError.isPaymentError(error) && error.reason._tag === "PaymentUnclear") {
 *   const isPaid = await X402.wasUsed(awakened, { chainId: error.chainId, ...error.reason })
 * }
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const wasUsed = (awakened: Awakened.Awakened, options: wasUsed.Options): Promise<boolean> =>
  run(internal.wasUsed(awakened, options), options)
