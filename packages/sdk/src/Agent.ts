/**
 * An NFT's agent as a whole: everything about it in one call, whether its parts belong together, and the search for
 * others.
 *
 * @stability stable
 * @since 0.1.0
 */
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import type { Address, Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as Identity from "./Identity.ts"
import type * as Indexer from "./Indexer.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import * as finding from "./internal/agent/find.ts"
import * as internal from "./internal/agent/get.ts"
import { iterate, run } from "./internal/run.ts"
import { verify as verifyAgent } from "./internal/verification/verify.ts"
import type * as NameError from "./NameError.ts"
import type * as Nft from "./Nft.ts"
import type * as Verification from "./Verification.ts"

/**
 * An NFT and its agent, as far as it has one.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Agent {
  readonly nft: Nft.Nft
  /** Who holds the NFT and manages the agent, or `null` for a token many can hold. */
  readonly holder: Address | null
  readonly standard: Nft.Standard
  /** The onchain identity, or `null` when the NFT has no agent. */
  readonly identity: Identity.Identity | null
  /** The NFT's own wallet, or `null` for a token many can hold. */
  readonly wallet: { readonly address: Address; readonly isCreated: boolean } | null
  /** Where the agent gets paid, or `null` when it has said nothing. */
  readonly paymentAddress: Address | null
  /**
   * The name, the description and the picture in the agent's file, or `null` without a file. The holder wrote it: show
   * it as text.
   */
  readonly profile: Indexer.Profile | null
  /** Why the agent's file could not be read. `profile` is `null` then. */
  readonly profileError: AgentError.AgentError | null
  /** The ENS name in the agent's file, such as `fox.eth`, only when the name confirms the agent. */
  readonly ensName: string | null
  /** Why the ENS name could not be read. `ensName` is `null` then, and may exist. */
  readonly ensNameError: AgentError.AgentError | ChainError.ChainError | ConfigError.ConfigError | null
}

/**
 * Types of `Agent.get`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Agent.get` reads.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
  }

  /**
   * Options for `Agent.get`.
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
   * What `Agent.get` fails with.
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
 * Reads an NFT and its agent: who holds it, its identity, its profile, its wallet, where it gets paid and its ENS name.
 *
 * **Details**
 *
 * - `identity` is `null` only when the NFT has no agent for certain. A lookup that fails rejects.
 * - `profile` and `ensName` come from the agent's file and ENS. A server that fails there leaves the rest, and
 *   `profileError` and `ensNameError` say so.
 * - `profile.image` is an HTTPS or a `data:image/` URL: an `ipfs://` one goes through the client's gateway, and any
 *   other is `null`.
 *
 * **Example** (Finding out what an NFT still needs)
 *
 * ```ts
 * import { Agent } from "@awakened-fun/sdk"
 *
 * const { ensName, identity, wallet } = await Agent.get(awakened, { nft })
 * const next = identity === null ? "register" : ensName === null ? "name" : wallet?.isCreated ? "done" : "wallet"
 * ```
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Agent> =>
  run(internal.get(awakened, options), options)

/**
 * Types of `Agent.getMany`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace getMany {
  /**
   * What `Agent.getMany` reads.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /** The NFTs, on any of the client's chains. */
    readonly nfts: ReadonlyArray<Nft.Nft>
  }

  /**
   * Options for `Agent.getMany`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the reads: it rejects with `signal.reason` and stops their requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Agent.getMany` answers for one NFT: its agent, or why it could not be read. The other one is `null`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type Answer =
    | { readonly agent: Agent; readonly error: null }
    | { readonly agent: null; readonly error: get.ErrorType }
}

/**
 * Reads a list of NFTs and their agents, in the list's order. Each NFT has an answer of its own, with its `agent` or its
 * `error`, so one that cannot be read never hides the others.
 *
 * **Gotchas**
 *
 * `agent` is there for an NFT without an agent too: its `identity` is `null` then. Look at `error` before you call an NFT
 * unregistered.
 *
 * **Example** (Listing the NFTs without an agent)
 *
 * ```ts
 * import { Agent } from "@awakened-fun/sdk"
 *
 * const answers = await Agent.getMany(awakened, { nfts })
 * const asleep = answers.filter(({ agent }) => agent?.identity === null)
 * ```
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const getMany = (
  awakened: Awakened.Awakened,
  options: getMany.Options
): Promise<ReadonlyArray<getMany.Answer>> =>
  run(Effect.map(internal.getMany(awakened, options), Arr.map(answerOf)), options)

const answerOf: (result: Result.Result<Agent, get.ErrorType>) => getMany.Answer = Result.match({
  onFailure: (error) => ({ agent: null, error }),
  onSuccess: (agent) => ({ agent, error: null })
})

/**
 * An agent `Agent.find` found. All of it but `profile` was read from the chain.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Found {
  readonly nft: Nft.Nft
  readonly standard: Nft.Standard
  /** Who holds the NFT and manages the agent, or `null` for a token many can hold. */
  readonly holder: Address | null
  /** The agent's number in the ERC-8004 registry of the NFT's chain. */
  readonly agentId: bigint
  /** The hash that names the link between the NFT and its agent (ERC-8217). */
  readonly ubid: Hex
  /** Where the agent's file is. Empty when nobody set it. */
  readonly fileUrl: string
  /**
   * What the indexer shows for the agent, and `null` when it was found without one. Somebody wrote it: it proves
   * nothing. `AgentFile.get` loads the agent's file as it is now.
   */
  readonly profile: Indexer.Profile | null
}

/**
 * A page of agents.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Page {
  /** The agents, the newest first. */
  readonly items: ReadonlyArray<Found>
  /** Pass it as `cursor` for the next page. `null` on the last page. */
  readonly cursor: string | null
}

/**
 * Types of `Agent.find`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace find {
  /**
   * A search among all agents. An agent has to match every filter that is given.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Filters {
    /** Only agents whose NFT this account holds now. */
    readonly holder?: Address | undefined
    /** Only agents of this collection. */
    readonly collection?: { readonly chainId: number; readonly address: Address } | undefined
    /** Words from the agent's name or description. */
    readonly text?: string | undefined
    /**
     * The chains to search. With `collection` it is the collection's.
     *
     * @default every chain the client can read and knows the agent contracts of. Testnets only when the client's own `chain`
     * is one, and then nothing else
     */
    readonly chains?: ReadonlyArray<number> | undefined
    /**
     * The most agents on a page, 100 at most.
     *
     * @default 50
     */
    readonly limit?: number | undefined
    /** The previous page's `cursor`. */
    readonly cursor?: string | undefined
    readonly agentId?: undefined
    readonly chainId?: undefined
  }

  /**
   * One agent by its ID. It needs no indexer.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface ById {
    readonly agentId: bigint
    readonly chainId: number
    readonly holder?: undefined
    readonly collection?: undefined
    readonly text?: undefined
    readonly chains?: undefined
    readonly limit?: undefined
    readonly cursor?: undefined
  }

  /**
   * What `Agent.find` searches for.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Parameters = Filters | ById

  /**
   * Options for `Agent.find`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Options = Parameters & {
    /** Aborts the search: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Agent.find` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | ChainError.ChainError
    | ConfigError.ConfigError
    | IndexerError.IndexerError
    | InputError.InputError
}

/**
 * Finds agents by who holds them, by collection, by words, or by ID. Without a filter it lists the newest agents.
 *
 * **When to use**
 *
 * Use to find NFTs you do not know yet. For one you know, `Agent.get` says more.
 *
 * **Details**
 *
 * - The client's indexer searches, and the chain confirms each agent: `bindingOf` and `tokenURI` on the ERC-8217 adapter,
 *   and `ownerOf` or `balanceOf` on the NFT. One that does not match is left out, such as an NFT the `holder` sold.
 * - So a page can have fewer agents than `limit`, or none. Only a `cursor` of `null` means that it was the last.
 * - A client with `indexer: null` finds agents by `agentId` only. Other searches reject with `ConfigError`
 *   (`IndexerNotConfigured`).
 *
 * **Gotchas**
 *
 * - An agent's name is no proof of who it is: anybody can call theirs the same. `nft` says which one it is.
 * - An agent registered a few minutes ago can be missing, because the indexer has not read it yet.
 *
 * **Example** (Listing an account's agents)
 *
 * ```ts
 * import { Agent } from "@awakened-fun/sdk"
 *
 * const { items, cursor } = await Agent.find(awakened, { holder })
 * const names = items.map(({ nft, profile }) => profile?.name ?? `#${nft.tokenId}`)
 * ```
 *
 * **Example** (Finding the NFT of an agent ID)
 *
 * ```ts
 * import { Agent } from "@awakened-fun/sdk"
 *
 * const { items: [agent] } = await Agent.find(awakened, { chainId: 1, agentId: 57013n })
 * ```
 *
 * @see findAll
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const find = (awakened: Awakened.Awakened, options: find.Options): Promise<Page> =>
  run(finding.find(awakened, options), options)

/**
 * Every agent `Agent.find` finds, page after page. The next page loads once the agents of the last one are used, so
 * leaving the loop stops the requests.
 *
 * **Example** (Counting a collection's agents)
 *
 * ```ts
 * import { Agent } from "@awakened-fun/sdk"
 *
 * let count = 0
 * for await (const agent of Agent.findAll(awakened, { collection })) {
 *   if (agent.holder !== null) count += 1
 * }
 * ```
 *
 * @see find
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const findAll = (awakened: Awakened.Awakened, options: find.Parameters): AsyncIterable<Found> =>
  iterate(finding.findAll(awakened, options))

/**
 * Types of `Agent.verify`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace verify {
  /**
   * What `Agent.verify` checks.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    /**
     * The agent somebody says is the NFT's. One that is not makes the answer `"invalid"`.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
    /**
     * The ENS name your app shows for the agent, such as one from its issuer.
     *
     * @default the name in the agent's file
     */
    readonly name?: string | undefined
  }

  /**
   * Options for `Agent.verify`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the checks: it rejects with `signal.reason` and stops their requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Agent.verify` fails with.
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
    | NameError.NameError
}

/**
 * Checks that the parts of an NFT's agent belong together: its ID, its file, its wallet, its name and its payment
 * address. `null` when the NFT has no agent.
 *
 * **Details**
 *
 * - `verdict` is `"invalid"` only for something the chain denies, and `"unknown"` when a read that decides it failed. A
 *   server that is down never makes an agent invalid.
 * - It reads `bindingOf`, `tokenURI` and `getAgentWallet` on the ERC-8217 adapter, `token` and the
 *   `PermissionUpdated` events of the ERC-6551 account, and the `agent-registration` record of ENSIP-25, all of the NFT's
 *   chain at one block.
 * - It rejects when it cannot find out which agent the NFT has, as `Agent.get` does.
 *
 * **Gotchas**
 *
 * - It does not say that the agent is honest, or that the collection is the one it looks like. A copy of a famous
 *   collection can have a valid agent: compare `nft.address` with the address you expect.
 * - A valid agent can have warnings. Show `"payments.address"` before somebody pays: after a sale the money can still go
 *   to the seller. Show `"wallet.access"` before somebody trusts what is in the wallet.
 * - It loads the agent's file and asks the domains in it, which a stranger chose. On a server, give the client a `fetch` that
 *   refuses private addresses.
 *
 * **Example** (Showing a badge, and the reasons without one)
 *
 * ```ts
 * import { Agent } from "@awakened-fun/sdk"
 *
 * const verification = await Agent.verify(awakened, { nft })
 * const hasBadge = verification?.verdict === "valid"
 * const reasons = verification?.checks.filter(({ outcome }) => outcome === "failed" || outcome === "warning")
 * ```
 *
 * @see Verification for each check
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const verify = (
  awakened: Awakened.Awakened,
  options: verify.Options
): Promise<Verification.Verification | null> => run(verifyAgent(awakened, options), options)
