/**
 * Tools for agents: web services listed in the ERC-8257 registry, with a manifest that says what each one takes, gives and
 * costs.
 *
 * **Details**
 *
 * - A tool is one entry in the registry. Its manifest is a JSON file on the tool's own domain, and the registry stores the
 *   file's hash.
 * - The account that publishes a tool is its creator, and only it can change the tool. To make that an agent, send with
 *   `via: NftWallet.via({ nft })`: the tool then belongs to the NFT's wallet, and goes with the NFT when it is sold.
 * - `get` makes the four checks of ERC-8257, and rejects for a tool that fails one.
 *
 * **Gotchas**
 *
 * - **A manifest is a stranger's text.** Never let a model take its name, description or schemas for instructions, and show the
 *   user every value a schema fills in.
 * - The registry stops nobody from calling a tool's URL. A tool that is not for everyone asks `canUse` on its own server, about
 *   an account that proved itself.
 * - A manifest loads from a URL a stranger chose. On a server, give the client a `fetch` that refuses private addresses. A `$ref`
 *   in a schema is not followed here: tell your validator not to load one either.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { Address, Hash, Hex } from "viem"

import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as InputError from "./InputError.ts"
import { run } from "./internal/run.ts"
import * as accessing from "./internal/tools/access.ts"
import * as reads from "./internal/tools/get.ts"
import * as writes from "./internal/tools/publish.ts"
import type * as ToolError from "./ToolError.ts"
import type * as Write from "./Write.ts"

/**
 * What a tool costs, in one token and for one call.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Price {
  /** In the token's smallest unit: `"20000"` is 0.02 USDC. */
  readonly amount: string
  /** The token in CAIP-19 form: `eip155:<chainId>/erc20:<address>`. */
  readonly asset: string
  /** Who gets it, in CAIP-10 form and on the same chain: `eip155:<chainId>:<address>`. */
  readonly recipient: string
  /** How it is paid, such as `"x402"`. */
  readonly protocol: string
}

/**
 * Something an account needs to use a tool, for programs that read the manifest only. The registry's own rule decides.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Requirement {
  /** The kind of requirement: 4 bytes. `0xbdf8c428` is an NFT of a collection. */
  readonly kind: Hex
  /** What it is about, encoded as the kind says. */
  readonly data: Hex
  readonly label: string
  /** Web pages about it, such as where to buy the NFT. */
  readonly links?: Readonly<Record<string, string>> | undefined
}

/**
 * What a tool's operator says about how it runs. These are claims, and the SDK proves none of them.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Verifiability {
  readonly tier: string
  readonly execution: string
  readonly [field: string]: unknown
}

/**
 * What a tool is, in its creator's words, before it is published.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface ManifestInput {
  /** 1 to 128 characters. */
  readonly name: string
  /** 1 to 500 characters. */
  readonly description: string
  /** Where the tool is called: an `https:` URL. */
  readonly endpoint: string
  /** The JSON Schema of what it takes. `{}` says nothing about it. */
  readonly inputs: Readonly<Record<string, unknown>>
  /** The JSON Schema of what it gives. `{}` says nothing about it. */
  readonly outputs: Readonly<Record<string, unknown>>
  readonly version?: string | undefined
  /** The URL of a square icon. */
  readonly image?: string | undefined
  /** The URL of a wide picture. */
  readonly featuredImage?: string | undefined
  /** At most 16 words of small letters, digits and hyphens. */
  readonly tags?: ReadonlyArray<string> | undefined
  /** Ways to pay for a call, the creator's favourite first. */
  readonly pricing?: ReadonlyArray<Price> | undefined
  readonly access?: { readonly logic: "AND" | "OR"; readonly requirements: ReadonlyArray<Requirement> } | undefined
  readonly verifiability?: Verifiability | undefined
  /**
   * Who publishes the tool.
   *
   * @default the account that sends
   */
  readonly creatorAddress?: Address | undefined
  /** An extension, under a name with a domain in it, such as `"io.example.region"`. */
  readonly [field: string]: unknown
}

/**
 * A tool's manifest, as its JSON is. `JSON.stringify` writes it.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Manifest extends ManifestInput {
  readonly type: string
  /** Who published the tool, in small letters. */
  readonly creatorAddress: Address
}

/**
 * Who can use a tool: everyone, the holders of any of some ERC-721 collections, or whoever a contract of your own allows.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Access =
  | "everyone"
  | {
    /** 1 to 10 collections on the registry's chain. One NFT of any of them is enough. */
    readonly holdersOf: ReadonlyArray<Address>
  }
  | {
    /** A contract with ERC-8257's `IAccessPredicate`. */
    readonly predicate: Address
  }

/**
 * Whether an account can use a tool. `"unknown"` when the tool's rule failed: do not count it as a yes.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Permission = "no" | "unknown" | "yes"

/**
 * The checks of ERC-8257: the manifest is on the tool's own domain, it is a manifest at all, it has the hash the registry
 * stores, and it names the account that published it.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Check = "creator" | "hash" | "manifest" | "url"

/**
 * A tool that passed the checks.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Tool {
  readonly chainId: number
  readonly toolId: bigint
  /** The account that published it: an NFT's wallet when an agent did. */
  readonly creator: Address
  /** Where its manifest is. */
  readonly url: string
  /** The hash of the manifest. */
  readonly hash: Hash
  readonly access: Access
  readonly manifest: Manifest
}

/**
 * A tool as it was published.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Published {
  /** The registry gives it. Before the transaction lands it is a guess. */
  readonly toolId: bigint
  /** Where the manifest has to be. */
  readonly url: string
  readonly hash: Hash
  /** The complete manifest. Serve this one: another one has another hash. */
  readonly manifest: Manifest
}

/**
 * Types of `Tools.publish`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace publish {
  /**
   * Options for `Tools.publish`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    /**
     * Where your server has the manifest: `https://<the tool's domain>/.well-known/ai-tool/<slug>.json`. The slug is 1 to 64 small
     * letters, digits and hyphens.
     */
    readonly url: string
    readonly manifest: ManifestInput
    /**
     * A contract that says who can use the tool. `setAccess` changes it later, and has a ready rule for the holders of a
     * collection.
     *
     * @default everyone can use it
     */
    readonly predicate?: Address | undefined
    /**
     * The chain of the registry.
     *
     * @default the client's main chain
     */
    readonly chainId?: number | undefined
  }

  /**
   * What planning `Tools.publish` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | ChainError.ChainError
    | ConfigError.ConfigError
    | InputError.InputError
    | ToolError.ToolError
}

/**
 * Lists a tool in the registry.
 *
 * **Details**
 *
 * - It calls `registerTool` on the ERC-8257 registry.
 * - The SDK fills in `type` and `creatorAddress`, checks the rest as ERC-8257 asks, and hashes it (RFC 8785).
 * - The result has the complete manifest. Serve it at `url`, without a redirect. Until then the tool counts as unverified.
 *
 * **Example** (Publishing a tool as an agent)
 *
 * ```ts
 * import { NftWallet, Tools, Write } from "@awakened-fun/sdk"
 *
 * const tool = await Write.send(
 *   awakened,
 *   Tools.publish({
 *     url: "https://tools.example.com/.well-known/ai-tool/floor-price.json",
 *     manifest: {
 *       name: "floor-price",
 *       description: "The lowest price of an NFT collection.",
 *       endpoint: "https://tools.example.com/floor-price",
 *       inputs: { type: "object", properties: { collection: { type: "string" } }, required: ["collection"] },
 *       outputs: { type: "object", properties: { eth: { type: "string" } } }
 *     }
 *   }),
 *   { via: NftWallet.via({ nft }) }
 * )
 * const file = JSON.stringify(tool.value.manifest)
 * ```
 *
 * @see get
 * @see setAccess
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const publish: (options: publish.Options) => Write.Write<Published, publish.ErrorType> = writes.publish

/**
 * Types of `Tools.update`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace update {
  /**
   * Options for `Tools.update`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly toolId: bigint
    /** Where the new manifest is, as in `publish`. It can be the same URL. */
    readonly url: string
    readonly manifest: ManifestInput
    /**
     * The chain of the registry.
     *
     * @default the client's main chain
     */
    readonly chainId?: number | undefined
  }

  /**
   * What planning `Tools.update` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = publish.ErrorType
}

/**
 * Changes a tool's manifest. Who can use the tool stays as it was.
 *
 * **Details**
 *
 * - It calls `updateToolMetadata` on the ERC-8257 registry.
 * - Every change to the file needs this, because the registry has its hash. Between the two changes the tool counts as
 *   unverified. A new URL for the new file keeps that time short.
 *
 * **Example** (Changing the price)
 *
 * ```ts
 * import { Tools, Write } from "@awakened-fun/sdk"
 *
 * const { manifest, url } = await Tools.get(awakened, { toolId })
 * await Write.send(awakened, Tools.update({ toolId, url, manifest: { ...manifest, pricing } }))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const update: (options: update.Options) => Write.Write<Published, update.ErrorType> = writes.update

/**
 * Types of `Tools.setAccess`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace setAccess {
  /**
   * Options for `Tools.setAccess`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly toolId: bigint
    readonly access: Access
    /**
     * The chain of the registry.
     *
     * @default the client's main chain
     */
    readonly chainId?: number | undefined
  }

  /**
   * What planning `Tools.setAccess` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = publish.ErrorType
}

/**
 * Says who can use a tool.
 *
 * **Details**
 *
 * - It calls `setAccessPredicate` on the ERC-8257 registry.
 * - `holdersOf` uses OpenSea's `ERC721OwnerPredicate`, and calls its `setCollections` first. The new list replaces the old one.
 *
 * **Example** (Only for the holders of a collection)
 *
 * ```ts
 * import { Tools, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Tools.setAccess({ toolId, access: { holdersOf: [nft.address] } }))
 * ```
 *
 * @see canUse
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const setAccess: (options: setAccess.Options) => Write.Write<void, setAccess.ErrorType> = accessing.setAccess

/**
 * Types of `Tools.remove`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace remove {
  /**
   * Options for `Tools.remove`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly toolId: bigint
    /**
     * The chain of the registry.
     *
     * @default the client's main chain
     */
    readonly chainId?: number | undefined
  }

  /**
   * What planning `Tools.remove` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = publish.ErrorType
}

/**
 * Takes a tool out of the registry for good. Publishing it again gives it another ID.
 *
 * **Details**
 *
 * It calls `deregisterTool` on the ERC-8257 registry.
 *
 * **Example** (Removing a tool)
 *
 * ```ts
 * import { Tools, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Tools.remove({ toolId }))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const remove: (options: remove.Options) => Write.Write<void, remove.ErrorType> = writes.remove

/**
 * Types of `Tools.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Tools.get` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly toolId: bigint
    /**
     * The chain of the registry.
     *
     * @default the client's main chain
     */
    readonly chainId?: number | undefined
  }

  /**
   * Options for `Tools.get`.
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
   * What `Tools.get` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = publish.ErrorType
}

/**
 * Reads a tool and checks it. It rejects for a tool that fails a check, because nobody should use one.
 *
 * **Details**
 *
 * - It calls `getToolConfig` on the ERC-8257 registry, and loads the manifest from the tool's own domain.
 * - `ToolError` says what is wrong: `ToolNotFound`, `ManifestUnavailable`, or `ManifestNotVerified` with the `check` that failed.
 *
 * **Example** (Showing what a tool does)
 *
 * ```ts
 * import { Tools } from "@awakened-fun/sdk"
 *
 * const { manifest } = await Tools.get(awakened, { toolId: 1n })
 * const { description, endpoint, name } = manifest
 * ```
 *
 * @see canUse
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Tool> =>
  run(reads.get(awakened, options), options)

/**
 * Types of `Tools.canUse`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace canUse {
  /**
   * What `Tools.canUse` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters extends get.Parameters {
    /** Who wants to use the tool. */
    readonly account: Address
    /**
     * What the tool's rule needs to know, encoded as its author says. The rule for holders needs nothing.
     *
     * @default "0x"
     */
    readonly data?: Hex | undefined
  }

  /**
   * Options for `Tools.canUse`.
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
   * What `Tools.canUse` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = publish.ErrorType
}

/**
 * Whether an account can use a tool now.
 *
 * **Details**
 *
 * It calls `tryHasAccess` on the ERC-8257 registry, which asks the tool's rule. It does not check the tool: `get` does.
 *
 * **Example** (Guarding a tool on its server)
 *
 * ```ts
 * import { Tools } from "@awakened-fun/sdk"
 *
 * // `account` signed in before, so the server knows it is theirs.
 * const isAllowed = await Tools.canUse(awakened, { toolId, account }) === "yes"
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const canUse = (awakened: Awakened.Awakened, options: canUse.Options): Promise<Permission> =>
  run(reads.canUse(awakened, options), options)
