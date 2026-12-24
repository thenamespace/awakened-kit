/**
 * Skills that an NFT carries (ERC-8338): instructions and code for a model, whose hash is in the NFT's contract. Kept out of the
 * barrel, because the standard is young and few apps need it: import `@awakened-fun/sdk/Skills`.
 *
 * **Details**
 *
 * A skill is an NFT of a contract of its own, and this module reads it. It makes none, because that needs a contract somebody
 * deploys first.
 *
 * **Gotchas**
 *
 * - **A skill is a stranger's instructions for a model.** The hash proves that nobody changed them on the way. It says nothing
 *   about whether they are safe. Let a person read a skill, or run it where it can do no harm.
 * - **Anybody can send a skill to a wallet.** That an agent has it does not mean that its holder wants it used.
 * - Unless `isFrozen` is `true`, `updateAuthority` can change the skill at any time, also after a sale. Keep the `packageHash` you
 *   agreed to, and ask again when it is another one.
 * - It loads from URLs a stranger chose. On a server, give the client a `fetch` that refuses private addresses.
 *
 * @stability experimental
 * @since 0.1.0
 */
import type { Address, Hash } from "viem"

import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as InputError from "./InputError.ts"
import { run } from "./internal/run.ts"
import * as reads from "./internal/skills/read.ts"
import type * as Nft from "./Nft.ts"
import type * as NftWallet from "./NftWallet.ts"
import type { SkillError } from "./SkillError.ts"

/**
 * A skill, as its contract describes it. It is an `Nft` too, so it goes into `get` as it is.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Skill extends Nft.Nft {
  readonly owner: Address
  /** Who can change the skill. A sale does not change that. */
  readonly updateAuthority: Address
  /** Whether nobody can change the skill anymore. */
  readonly isFrozen: boolean
  /** From 1, and one more with each change. */
  readonly version: bigint
  /** The SHA-256 of the main document. */
  readonly documentHash: Hash
  /** The SHA-256 of the list of all files. It changes with any of them. */
  readonly packageHash: Hash
  /** Where the publisher says the package is. */
  readonly url: string
}

/**
 * A skill with its main document.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Loaded extends Skill {
  /** The main document, mostly Markdown. It is a stranger's text. */
  readonly document: string
}

/**
 * The skills an agent has.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Listed {
  /** In the order they arrived. */
  readonly items: ReadonlyArray<Skill>
  /** Whether the whole history was read. When it is `false`, there can be older ones. */
  readonly isComplete: boolean
}

/**
 * Types of `Skills.list`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace list {
  /**
   * What `Skills.list` reads.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /** The agent's NFT. */
    readonly nft: Nft.Nft
    /** The contracts to look in, on the NFT's chain. */
    readonly contracts: ReadonlyArray<Address>
    /**
     * The block to start from, when you know that the contracts are not older. It saves requests.
     *
     * @default 0
     */
    readonly fromBlock?: bigint | undefined
  }

  /**
   * Options for `Skills.list`.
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
   * What `Skills.list` fails with.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = NftWallet.ErrorType
}

/**
 * Lists the skills in the NFT's wallet and in its holder's, from the contracts you name.
 *
 * **Details**
 *
 * It reads the `Transfer` events of the contracts, newest first, in at most 100 requests and about 30 seconds. Then it asks each
 * contract who has the skill now, with `ownerOf` and ERC-8338's `skillOf`, `skillURI`, `updateAuthorityOf` and `isSkillFrozen`.
 *
 * **Example** (Showing what an agent can do)
 *
 * ```ts
 * import * as Skills from "@awakened-fun/sdk/Skills"
 *
 * const { items } = await Skills.list(awakened, { nft, contracts: [skillContract] })
 * const documents = await Promise.allSettled(items.map((skill) => Skills.get(awakened, { skill })))
 * ```
 *
 * @see get
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const list = (awakened: Awakened.Awakened, options: list.Options): Promise<Listed> =>
  run(reads.list(awakened, options), options)

/**
 * Types of `Skills.get`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Skills.get` reads.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /** The skill's own NFT: its contract, token ID and chain. */
    readonly skill: Nft.Nft
  }

  /**
   * Options for `Skills.get`.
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
   * What `Skills.get` fails with.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | ChainError.ChainError
    | ConfigError.ConfigError
    | InputError.InputError
    | SkillError
}

/**
 * Reads a skill and its main document, once the document is proven to be the one the contract promises.
 *
 * **Details**
 *
 * - It takes the document from the contract when it is there (`skillDocument`). Otherwise it loads the package from `skillURI`,
 *   and the document from IPFS, through `gateways.ipfs`.
 * - It checks the package's hash, its encoding and its rules, and then the document's hash. When one is wrong, it fails with
 *   `SkillNotVerified` and does not return the text.
 * - An encrypted document fails with `SkillEncrypted`.
 *
 * **Gotchas**
 *
 * It does not load or check the other files of the skill, and does not compare the package with the version before.
 *
 * **Example** (Reading a skill)
 *
 * ```ts
 * import * as Skills from "@awakened-fun/sdk/Skills"
 *
 * const { document, isFrozen, updateAuthority } = await Skills.get(awakened, {
 *   skill: { chainId: 1, address: skillContract, tokenId: 1n }
 * })
 * ```
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Loaded> =>
  run(reads.get(awakened, options), options)
