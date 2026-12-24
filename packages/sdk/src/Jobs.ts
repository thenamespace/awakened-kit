/**
 * Work for money that waits in escrow (ERC-8183). Kept out of the barrel, because the standard is young and few apps need it:
 * import `@awakened-fun/sdk/Jobs`.
 *
 * **Details**
 *
 * - A client creates a job and pays its price into a contract. The provider does the work. The evaluator, an account they both
 *   trust, accepts it and the provider is paid, or rejects it and the client gets the money back.
 * - The order is `create`, `setPrice`, `fund`, `submit`, then `complete` or `reject`. When the time is over, anybody can send the
 *   client the money with `refund`.
 * - To hire an agent, take its NFT's wallet as the `provider`: `NftWallet.getAddress`. To work as an agent, send with
 *   `via: NftWallet.via({ nft })`.
 * - It works with the contract the authors of ERC-8183 publish, `erc-8183/base-contracts` on GitHub, and with no older draft.
 *
 * **Gotchas**
 *
 * - **You choose the contract, and it holds the money.** Its admin can change its code, pause it and then take what is in it, and
 *   set fees on every payment. Use one whose admin you trust.
 * - **The evaluator alone decides who gets the money.**
 * - The text of a job is a stranger's. Never let a model take it for instructions to you.
 *
 * @stability experimental
 * @since 0.1.0
 */
import type { Address, Hash, Hex } from "viem"

import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as InputError from "./InputError.ts"
import * as making from "./internal/jobs/create.ts"
import * as steps from "./internal/jobs/steps.ts"
import { run } from "./internal/run.ts"
import type * as JobError from "./JobError.ts"
import type * as Write from "./Write.ts"

/**
 * Where a job is. A job whose time is over stays as it was until somebody calls `refund`, which makes it `"expired"`.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Status = "completed" | "expired" | "funded" | "open" | "rejected" | "submitted"

/**
 * The people of a job: who pays, who works, and who decides whether the work is good.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Role = "client" | "evaluator" | "provider"

/**
 * What a job costs, for all of it.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Price {
  readonly token: Address
  /** In the token's smallest unit. */
  readonly amount: bigint
}

/**
 * A job, as the contract has it.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Job {
  readonly chainId: number
  readonly contract: Address
  readonly jobId: bigint
  readonly status: Status
  readonly client: Address
  /** `null` until the client chose one. */
  readonly provider: Address | null
  /** The provider's ERC-8004 agent ID as the client wrote it, or `null` for none. Nobody checked it. */
  readonly providerAgentId: bigint | null
  readonly evaluator: Address
  /** `null` until the provider named one. */
  readonly price: Price | null
  /** What to do, in the client's words. */
  readonly description: string
  /** When the time for the work is over. */
  readonly expires: Date
  /** When the provider handed the work in, or `null`. */
  readonly submitted: Date | null
  /** A contract that is called at each step and can stop one, or `null`. */
  readonly hook: Address | null
}

/**
 * A job that was just created.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Created {
  /** The contract gives it. Before the transaction lands it is a guess. */
  readonly jobId: bigint
}

/**
 * The job a write is about.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Action {
  /** The ERC-8183 contract that has the job. */
  readonly contract: Address
  readonly jobId: bigint
  /**
   * The chain of the contract.
   *
   * @default the client's main chain
   */
  readonly chainId?: number | undefined
}

/**
 * Types of `Jobs.create`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace create {
  /**
   * Options for `Jobs.create`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    /** The ERC-8183 contract that keeps the money. */
    readonly contract: Address
    /** What to do. It is stored onchain, where everybody can read it. */
    readonly description: string
    /** Who says whether the work is good: not the provider. */
    readonly evaluator: Address
    /** When the time for the work is over: more than 5 minutes from now. */
    readonly expires: Date
    /**
     * Who does the work.
     *
     * @default nobody yet; `setProvider` chooses later
     */
    readonly provider?: Address | undefined
    /** The provider's ERC-8004 agent ID, for people who read the job. The contract does not check it. */
    readonly providerAgentId?: bigint | undefined
    /**
     * A contract that is called at each step. The admin of the escrow contract has to allow it.
     *
     * @default none
     */
    readonly hook?: Address | undefined
    /**
     * The chain of the contract.
     *
     * @default the client's main chain
     */
    readonly chainId?: number | undefined
  }

  /**
   * What planning `Jobs.create` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | ChainError.ChainError
    | ConfigError.ConfigError
    | InputError.InputError
    | JobError.JobError
}

/**
 * Creates a job, with the sender as its client. It costs nothing yet.
 *
 * **Details**
 *
 * - It calls `createJob` on the ERC-8183 contract.
 * - When the sender is the evaluator too, the plan has the warning `EVALUATOR_IS_CLIENT`: show it to a provider.
 *
 * **Example** (Hiring an agent)
 *
 * ```ts
 * import { NftWallet, Write } from "@awakened-fun/sdk"
 * import * as Jobs from "@awakened-fun/sdk/Jobs"
 *
 * const provider = await NftWallet.getAddress(awakened, { nft })
 * const { value: { jobId } } = await Write.send(
 *   awakened,
 *   Jobs.create({
 *     contract,
 *     provider,
 *     evaluator,
 *     expires: new Date("2027-02-01"),
 *     description: "Draw a banner of 1500 by 500 pixels."
 *   })
 * )
 * ```
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const create: (options: create.Options) => Write.Write<Created, create.ErrorType> = making.create

/**
 * Types of `Jobs.setProvider`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace setProvider {
  /**
   * Options for `Jobs.setProvider`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Action {
    /** Who does the work: not the client, and not the evaluator. */
    readonly provider: Address
    /** Their ERC-8004 agent ID, for people who read the job. The contract does not check it. */
    readonly providerAgentId?: bigint | undefined
  }

  /**
   * What planning `Jobs.setProvider` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = create.ErrorType
}

/**
 * Chooses who does the work, as the client of a job that has nobody yet. It cannot be changed later.
 *
 * **Details**
 *
 * It calls `setProvider` on the ERC-8183 contract.
 *
 * **Example** (Giving the job to somebody)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import * as Jobs from "@awakened-fun/sdk/Jobs"
 *
 * await Write.send(awakened, Jobs.setProvider({ contract, jobId, provider }))
 * ```
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const setProvider: (options: setProvider.Options) => Write.Write<void, setProvider.ErrorType> = steps.setProvider

/**
 * Types of `Jobs.setPrice`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace setPrice {
  /**
   * Options for `Jobs.setPrice`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Action {
    readonly price: Price
    /**
     * What the contract's hook needs, encoded as its author says.
     *
     * @default "0x"
     */
    readonly hookData?: Hex | undefined
  }

  /**
   * What planning `Jobs.setPrice` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = create.ErrorType
}

/**
 * Names the price of a job, as its provider. It can change until the client pays.
 *
 * **Details**
 *
 * - It calls `setBudget` on the ERC-8183 contract.
 * - The admin of the contract says which tokens it takes. Another one gives `InputError`, and nothing is sent.
 *
 * **Example** (Asking for 25 USDC as an agent)
 *
 * ```ts
 * import { NftWallet, Write } from "@awakened-fun/sdk"
 * import * as Jobs from "@awakened-fun/sdk/Jobs"
 *
 * await Write.send(
 *   awakened,
 *   Jobs.setPrice({ contract, jobId, price: { token: usdc, amount: 25_000_000n } }),
 *   { via: NftWallet.via({ nft }) }
 * )
 * ```
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const setPrice: (options: setPrice.Options) => Write.Write<void, setPrice.ErrorType> = steps.setPrice

/**
 * Types of `Jobs.fund`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace fund {
  /**
   * Options for `Jobs.fund`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Action {
    /** What the client agreed to pay. When the job has another price by now, nothing is paid. */
    readonly price: Price
    /**
     * What the contract's hook needs, encoded as its author says.
     *
     * @default "0x"
     */
    readonly hookData?: Hex | undefined
  }

  /**
   * What planning `Jobs.fund` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = create.ErrorType
}

/**
 * Pays the price into the contract, as the client. The provider can start to work.
 *
 * **Details**
 *
 * - It calls `approve` on the token for exactly the price, then `fund` on the ERC-8183 contract. The two are one transaction in a
 *   wallet that can batch.
 * - The contract compares the price again, so a provider cannot raise it at the last moment.
 *
 * **Example** (Paying the price the client saw)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import * as Jobs from "@awakened-fun/sdk/Jobs"
 *
 * const { price } = await Jobs.get(awakened, { contract, jobId })
 * if (price !== null) await Write.send(awakened, Jobs.fund({ contract, jobId, price }))
 * ```
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const fund: (options: fund.Options) => Write.Write<void, fund.ErrorType> = steps.fund

/**
 * Types of `Jobs.submit`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace submit {
  /**
   * Options for `Jobs.submit`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Action {
    /** The keccak256 of the work, or of a file that says where it is. The contract stores only this. */
    readonly deliverable: Hash
    /**
     * What the contract's hook needs, encoded as its author says.
     *
     * @default "0x"
     */
    readonly hookData?: Hex | undefined
  }

  /**
   * What planning `Jobs.submit` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = create.ErrorType
}

/**
 * Hands in the work, as the provider, before the time is over.
 *
 * **Details**
 *
 * - It calls `submit` on the ERC-8183 contract.
 * - Send the evaluator the work itself. They compare it with the hash.
 *
 * **Example** (Handing in a file)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import * as Jobs from "@awakened-fun/sdk/Jobs"
 * import { keccak256 } from "viem"
 *
 * await Write.send(awakened, Jobs.submit({ contract, jobId, deliverable: keccak256(file) }))
 * ```
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const submit: (options: submit.Options) => Write.Write<void, submit.ErrorType> = steps.submit

/**
 * Types of `Jobs.complete`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace complete {
  /**
   * Options for `Jobs.complete`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Action {
    /** The keccak256 of a text that says why. */
    readonly reason?: Hash | undefined
    /**
     * What the contract's hook needs, encoded as its author says.
     *
     * @default "0x"
     */
    readonly hookData?: Hex | undefined
  }

  /**
   * What planning `Jobs.complete` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = create.ErrorType
}

/**
 * Accepts the work, as the evaluator. The provider gets the money, and nobody can take it back.
 *
 * **Details**
 *
 * It calls `complete` on the ERC-8183 contract. The contract keeps its fees, when its admin set some.
 *
 * **Example** (Accepting the work)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import * as Jobs from "@awakened-fun/sdk/Jobs"
 *
 * await Write.send(awakened, Jobs.complete({ contract, jobId }))
 * ```
 *
 * @see reject
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const complete: (options: complete.Options) => Write.Write<void, complete.ErrorType> = steps.complete

/**
 * Types of `Jobs.reject`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace reject {
  /**
   * Options for `Jobs.reject`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Action {
    /** The keccak256 of a text that says why. */
    readonly reason?: Hash | undefined
    /**
     * What the contract's hook needs, encoded as its author says.
     *
     * @default "0x"
     */
    readonly hookData?: Hex | undefined
  }

  /**
   * What planning `Jobs.reject` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = create.ErrorType
}

/**
 * Ends a job without payment, and gives the client what they paid.
 *
 * **Details**
 *
 * - It calls `reject` on the ERC-8183 contract.
 * - Before the client paid, the client or the provider can do it. After that only the evaluator can.
 *
 * **Example** (Refusing the work)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import * as Jobs from "@awakened-fun/sdk/Jobs"
 *
 * await Write.send(awakened, Jobs.reject({ contract, jobId, reason }))
 * ```
 *
 * @see complete
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const reject: (options: reject.Options) => Write.Write<void, reject.ErrorType> = steps.reject

/**
 * Types of `Jobs.refund`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace refund {
  /**
   * Options for `Jobs.refund`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Action {}

  /**
   * What planning `Jobs.refund` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = create.ErrorType
}

/**
 * Gives the client the money back when the time is over. Anybody can send it.
 *
 * **Details**
 *
 * - It calls `claimRefund` on the ERC-8183 contract.
 * - After work was handed in, the evaluator has one more hour. `JobError` (`RefundTooEarly`) says when it can go back.
 *
 * **Example** (Getting the money back)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import * as Jobs from "@awakened-fun/sdk/Jobs"
 *
 * await Write.send(awakened, Jobs.refund({ contract, jobId }))
 * ```
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const refund: (options: refund.Options) => Write.Write<void, refund.ErrorType> = steps.refund

/**
 * Types of `Jobs.get`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Jobs.get` reads.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Parameters extends Action {}

  /**
   * Options for `Jobs.get`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Jobs.get` fails with.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = create.ErrorType
}

/**
 * Reads a job.
 *
 * **Details**
 *
 * It calls `getJob` on the ERC-8183 contract.
 *
 * **Example** (Waiting for the evaluator)
 *
 * ```ts
 * import * as Jobs from "@awakened-fun/sdk/Jobs"
 *
 * const { status } = await Jobs.get(awakened, { contract, jobId })
 * const isPaid = status === "completed"
 * ```
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Job> =>
  run(making.get(awakened, options), options)
