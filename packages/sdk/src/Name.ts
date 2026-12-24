/**
 * The agent's ENS name. The SDK does not sell or store names: the app brings an issuer, which is its own API, or the
 * holder uses a name they already have.
 *
 * **Details**
 *
 * - Names live on Ethereum, whatever chain the NFT is on. An NFT on Sepolia has one of ENS on Sepolia.
 * - A name counts only when it confirms the agent with a record of its own (ENSIP-25). Anybody can write any name into an
 *   agent's file.
 *
 * @stability stable
 * @since 0.1.0
 */
import type { Account, Address, Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as Endpoints from "./Endpoints.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import * as internal from "./internal/name/check.ts"
import * as reads from "./internal/name/get.ts"
import * as issuing from "./internal/name/issue.ts"
import { fromPromise } from "./internal/name/issuer.ts"
import * as belonging from "./internal/name/records.ts"
import * as requests from "./internal/name/request.ts"
import * as setting from "./internal/name/set.ts"
import { run } from "./internal/run.ts"
import type * as NameError from "./NameError.ts"
import type * as Nft from "./Nft.ts"
import type * as WalletError from "./WalletError.ts"
import type * as Write from "./Write.ts"

/**
 * An agent's name.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Name {
  readonly name: string
  /** Whether the name has the record that confirms the agent (ENSIP-25). Without it, anybody may have made this up. */
  readonly isConfirmed: boolean
}

/**
 * Whether a label can be issued: nobody has it, somebody has it, or the issuer does not give it out.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Availability = "free" | "taken" | "refused"

/**
 * The ENS records that belong on an agent's name.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Records {
  /**
   * Text records by key: the one that confirms the agent (ENSIP-25), the NFT as the `avatar`, and what `Name.Additions` adds.
   */
  readonly texts: Readonly<Record<string, string>>
  /** Address records: the NFT's wallet on the NFT's chain, once the wallet exists. `coinType` is ENSIP-11's. */
  readonly addresses: ReadonlyArray<{ readonly coinType: number; readonly address: Address }>
}

/**
 * What an app can add to a name's records (ENSIP-26).
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Additions {
  /** Where the agent can be reached: the `agent-endpoint[…]` records. Each is an `https:` URL. */
  readonly endpoints?: Endpoints.Endpoints | undefined
  /**
   * What the agent is and how to work with it, for other agents to read: the `agent-context` record. Plain text, Markdown or
   * JSON.
   */
  readonly context?: string | undefined
}

/**
 * What an issuer gets when it should issue a name. It is plain JSON, so `JSON.stringify` sends it to a server, where
 * `Name.checkRequest` checks it.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Request {
  /** The part before the issuer's own name, such as `"momo"`. */
  readonly label: string
  /** The issuer's own name, such as `"example.eth"`. */
  readonly parent: string
  readonly nft: { readonly chainId: number; readonly address: Address; readonly tokenId: string }
  readonly agentId: string
  /** Where the agent can be reached, and how, as its holder asked. The signature covers both. */
  readonly endpoints?: Endpoints.Endpoints | undefined
  readonly context?: string | undefined
  /** What to write on the name. A server takes these from `Name.checkRequest`, not from the request. */
  readonly records: Records
  /** The proof that the holder asked, with `sign: true`. */
  readonly signature?: {
    readonly account: Address
    /** When it stops counting, in seconds since 1970. */
    readonly expiresAt: number
    readonly value: Hex
  } | undefined
}

/**
 * A request `Name.checkRequest` found good.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface CheckedRequest {
  readonly label: string
  readonly nft: Nft.Nft
  readonly agentId: bigint
  /** Who asked: it holds the NFT, or is a delegate of the holder. */
  readonly account: Address
  /** What to write on the name, read from the chain. */
  readonly records: Records
}

/**
 * Your own API for names, such as an offchain resolver or a registrar of subnames.
 *
 * **Details**
 *
 * - `parent` is the name it issues under. The holder signs it, so no other issuer can use the request.
 * - `find` answers the name it issued to an NFT, or `null`.
 * - `check` answers whether a label can be issued.
 * - `issue` stores the name with the request's records and answers the full name, such as `"momo.example.eth"`. Asking
 *   again for the same NFT and label must succeed and replace the records.
 * - An Awakened error it rejects with, such as `NameError` (`LabelTaken`), reaches the app as it is. Any other becomes
 *   `IssuerFailed`.
 *
 * **Gotchas**
 *
 * An API that issues a name has to check itself that the holder of the NFT asks. `Name.checkRequest` does it.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Issuer {
  readonly parent: string
  readonly find: (nft: Nft.Nft, options: { readonly signal: AbortSignal }) => Promise<string | null>
  readonly check: (label: string, options: { readonly signal: AbortSignal }) => Promise<Availability>
  readonly issue: (request: Request, options: { readonly signal: AbortSignal }) => Promise<string>
}

/**
 * Types of `Name.get`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Name.get` reads.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    /**
     * The agent to read, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * Options for `Name.get`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /**
     * Asks this issuer which name the NFT has.
     *
     * @default the ENS name in the agent's file
     */
    readonly issuer?: Issuer | undefined
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Name.get` fails with.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | IndexerError.IndexerError
    | InputError.InputError
    | NameError.NameError
}

/**
 * Reads the agent's name, or `null` when it has none.
 *
 * **Details**
 *
 * It reads the `agent-registration` text record of ENSIP-25 through the ENS Universal Resolver.
 *
 * **Gotchas**
 *
 * Show a name only when `isConfirmed` is true. The holder writes the file, and can write somebody else's name into it.
 *
 * **Example** (Reading a name)
 *
 * ```ts
 * import { Name } from "@awakened-fun/sdk"
 *
 * const found = await Name.get(awakened, { nft })
 * const name = found?.isConfirmed ? found.name : undefined
 * ```
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Name | null> =>
  run(
    reads.get(awakened, {
      ...options,
      issuer: options.issuer &&
        fromPromise(options.issuer, { operation: "Name.get", chainId: options.nft.chainId })
    }),
    options
  )

/**
 * Types of `Name.check`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace check {
  /**
   * Options for `Name.check`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly issuer: Issuer
    readonly label: string
    /** Aborts the check, as when the user types on. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Name.check` fails with.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = NameError.NameError
}

/**
 * Asks the issuer whether a label is free, while the user types.
 *
 * **Details**
 *
 * A label ENS does not accept rejects with `NameError` (`InvalidName`) before the issuer is asked. `Momo` is one, and its
 * `suggestion` is `momo`.
 *
 * **Example** (Checking a label)
 *
 * ```ts
 * import { Name } from "@awakened-fun/sdk"
 *
 * const availability = await Name.check(awakened, { issuer, label: "momo" })
 * ```
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const check = (awakened: Awakened.Awakened, options: check.Options): Promise<Availability> =>
  run(
    internal.check(awakened, {
      label: options.label,
      issuer: fromPromise(options.issuer, { operation: "Name.check", account: awakened.account })
    }),
    options
  )

/**
 * Types of `Name.issue`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace issue {
  /**
   * What `Name.issue` asks for.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters extends Additions {
    readonly nft: Nft.Nft
    /** The part before the issuer's own name. */
    readonly label: string
    /**
     * The agent to name. Pass the one `Identity.register` returned right after registering: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
    /**
     * Ask the holder for a signature that proves the request, for an issuer whose API has no login of its own. It is one
     * more prompt, and counts for 10 minutes.
     *
     * @default false
     */
    readonly sign?: boolean | undefined
    /**
     * Who signs.
     *
     * @default the client's account
     */
    readonly account?: Account | Address | undefined
  }

  /**
   * Options for `Name.issue`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    readonly issuer: Issuer
    /** Aborts the call. The issuer may have stored the name already. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Name.issue` fails with.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | IndexerError.IndexerError
    | InputError.InputError
    | NameError.NameError
    | WalletError.WalletError
}

/**
 * Asks the issuer to give the agent a name, with every record that belongs on it. It sends no transaction itself.
 *
 * **Details**
 *
 * - It runs at once and answers with the name. `Name.set` is the one that returns a write to send.
 * - The NFT needs an agent first: it rejects with `AgentError` (`NotRegistered`) otherwise.
 * - `isConfirmed` says whether the records can be read already. An issuer that writes onchain needs a moment.
 * - When the NFT's wallet is created after the name, ask for the same label again: the records then have the wallet.
 *
 * **Example** (Naming a new agent)
 *
 * ```ts
 * import { Name } from "@awakened-fun/sdk"
 *
 * const issuer: Name.Issuer = {
 *   parent: "example.eth",
 *   find: (nft) => api.findName(nft),
 *   check: (label) => api.checkLabel(label),
 *   issue: (request) => api.issueName(request)
 * }
 *
 * const { name } = await Name.issue(awakened, { nft, issuer, label: "momo" })
 * ```
 *
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const issue = (awakened: Awakened.Awakened, options: issue.Options): Promise<Name> =>
  run(
    issuing.issue(awakened, {
      ...options,
      issuer: fromPromise(options.issuer, { operation: "Name.issue", chainId: options.nft.chainId })
    }),
    options
  )

/**
 * Types of `Name.set`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace set {
  /**
   * Options for `Name.set`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Additions {
    readonly nft: Nft.Nft
    /** The full name, such as `"momo.eth"`. */
    readonly name: string
    /**
     * The agent to name, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
    /**
     * Point the name's avatar and address at the NFT and its wallet even when the name has others.
     *
     * @default false
     */
    readonly replace?: boolean | undefined
  }

  /**
   * What planning `Name.set` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | IndexerError.IndexerError
    | InputError.InputError
    | NameError.NameError
}

/**
 * Gives the agent an ENS name its holder already has, by writing the records to the name.
 *
 * **Details**
 *
 * - It calls `setText` and `setAddr` on the name's resolver, in one `multicall`. An ENSv2 resolver has `setAddress`.
 * - It returns a write, and nothing happens until `Write.send` sends it. `Name.issue` is the one that runs at once.
 * - It is a transaction on Ethereum. For an NFT on another chain it cannot share a `Write.send` with the agent's writes.
 * - The NFT needs an agent first. The name confirms the agent's ID, which is certain only once the agent is registered,
 *   so it cannot share a send with `Identity.register` either.
 * - A name keeps the avatar and the address it has, and the plan says so in `warnings`.
 * - It fails with `NameError` (`NameNotWritable`) when the sender does not manage the name.
 *
 * **Gotchas**
 *
 * - `replace` changes where money sent to the name goes: to the NFT's wallet.
 * - The agent's file has to name it too, or apps that start from the agent do not find it. Add `ensName` with
 *   `AgentFile.make`.
 *
 * **Example** (Using a name you have)
 *
 * ```ts
 * import { Name, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Name.set({ nft, name: "momo.eth" }))
 * ```
 *
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const set: (options: set.Options) => Write.Write<void, set.ErrorType> = setting.set

/**
 * Types of `Name.getRecords`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace getRecords {
  /**
   * What `Name.getRecords` reads.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters extends Additions {
    readonly nft: Nft.Nft
    /**
     * The agent to read, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * Options for `Name.getRecords`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Name.getRecords` fails with.
   *
   * @stability stable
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
 * The records that belong on the agent's name, for an app that writes them itself. It does not read what a name has now.
 *
 * **Example** (Listing the records)
 *
 * ```ts
 * import { Name } from "@awakened-fun/sdk"
 *
 * const { addresses, texts } = await Name.getRecords(awakened, { nft })
 * ```
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const getRecords = (awakened: Awakened.Awakened, options: getRecords.Options): Promise<Records> =>
  run(belonging.getRecords(awakened, options), options)

/**
 * Types of `Name.checkRequest`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace checkRequest {
  /**
   * What `Name.checkRequest` checks.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /** The request as it arrived, such as `await request.json()`. */
    readonly request: unknown
    /** The name you issue under, such as `"example.eth"`. A request for another issuer is refused. */
    readonly parent: string
    /** The account your API signed in. A request without a signature needs it. */
    readonly account?: Address | undefined
  }

  /**
   * Options for `Name.checkRequest`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the check: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Name.checkRequest` fails with.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | IndexerError.IndexerError
    | InputError.InputError
    | NameError.NameError
}

/**
 * Checks a name request on the issuer's server, before the name is stored.
 *
 * **Details**
 *
 * - It checks who asks, with the request's signature or the `account` you signed in, and that this account holds the NFT
 *   or is a delegate of the holder.
 * - It checks that the agent is the NFT's, and makes the records itself, from the chain and the request's
 *   `endpoints` and `context`. The request's own records are ignored.
 * - A request that proves nothing rejects with `NameError` (`RequestInvalid`), and one of somebody who does not hold the
 *   NFT with `AgentError` (`NotHolder`).
 *
 * **Gotchas**
 *
 * - It does not know which labels are taken. That is the issuer's own check.
 * - An NFT on a testnet costs nothing. A client of a real network reaches one only when you gave it a transport for that chain,
 *   and then `nft.chainId` says so.
 *
 * **Example** (An endpoint that issues names)
 *
 * ```ts
 * import { Name } from "@awakened-fun/sdk"
 *
 * export const POST = async (request: Request) => {
 *   const checked = await Name.checkRequest(awakened, { request: await request.json(), parent: "example.eth" })
 *   await names.save(checked.label, checked.nft, checked.records)
 *
 *   return Response.json({ name: `${checked.label}.example.eth` })
 * }
 * ```
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const checkRequest = (awakened: Awakened.Awakened, options: checkRequest.Options): Promise<CheckedRequest> =>
  run(requests.checkRequest(awakened, options), options)
