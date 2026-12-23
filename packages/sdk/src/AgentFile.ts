/**
 * The agent's file (ERC-8004): a JSON document that says what the agent is called, what it looks like and where it can
 * be reached. The identity points at it with a URL, and an app puts it where it wants.
 *
 * **Gotchas**
 *
 * A file's text comes from whoever wrote it. Treat it as data: never as instructions for a model, and never as HTML.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Result from "effect/Result"
import type { Address } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import * as internal from "./internal/agentFile/agentFile.ts"
import * as loading from "./internal/agentFile/load.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"

/**
 * An agent's file, as its JSON is. `JSON.stringify` writes it back.
 *
 * **Details**
 *
 * Every field can be missing, because files made by others leave some out. Fields the standard does not name are kept.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface AgentFile {
  readonly type?: string | undefined
  readonly name?: string | undefined
  readonly description?: string | undefined
  readonly image?: string | undefined
  /** Where the agent can be reached. */
  readonly services?: ReadonlyArray<Service> | undefined
  /** The onchain identities the file says it belongs to. It proves nothing alone. */
  readonly registrations?: ReadonlyArray<Registration> | undefined
  readonly active?: boolean | undefined
  readonly x402Support?: boolean | undefined
  readonly supportedTrust?: ReadonlyArray<string> | undefined
  readonly [field: string]: unknown
}

/**
 * One way to reach the agent.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Service {
  /** What it is: `"web"`, `"A2A"`, `"MCP"`, `"ENS"`, `"email"` and so on. */
  readonly name: string
  /** Its URL, name or address. */
  readonly endpoint: string
  readonly version?: string | undefined
  readonly [field: string]: unknown
}

/**
 * An onchain identity a file names.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Registration {
  /** A number in the standard. Some files have a string, or `null` until the agent is registered. */
  readonly agentId: number | string | null
  /** The registry, as `eip155:<chainId>:<address>`. */
  readonly agentRegistry: string
  readonly [field: string]: unknown
}

/**
 * Types of `AgentFile.make`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace make {
  /**
   * What `AgentFile.make` puts in the file.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly name: string
    readonly description: string
    /** The picture's URL. */
    readonly image: string
    /** Where the agent can be reached, such as `{ name: "web", endpoint: "https://…" }`. */
    readonly services?: ReadonlyArray<Service> | undefined
    /** The agent's ENS name, added to `services`. */
    readonly ensName?: string | undefined
    /**
     * The identity the file belongs to. It is known only after `Identity.register`, so a file made before leaves it
     * out, or gets it later.
     */
    readonly agent?: {
      readonly chainId: number
      readonly agentId: bigint
      /**
       * The ERC-8004 registry.
       *
       * @default the registry on Ethereum, Base and Robinhood Chain, which have it at one address
       */
      readonly identityRegistry?: Address | undefined
    } | undefined
    /**
     * Whether the agent runs.
     *
     * @default true
     */
    readonly active?: boolean | undefined
    /**
     * Whether the agent takes x402 payments.
     *
     * @default false
     */
    readonly x402Support?: boolean | undefined
    /** How the agent can be trusted, such as `"reputation"`. */
    readonly supportedTrust?: ReadonlyArray<string> | undefined
  }
}

/**
 * Makes an agent's file, with the type, services and registrations in the standard's form.
 *
 * **Example** (A file for an NFT with an identity)
 *
 * ```ts import.meta.vitest
 * import { AgentFile } from "@awakened-fun/sdk"
 *
 * const file = AgentFile.make({
 *   name: "Momo",
 *   description: "A bored ape that plays chess.",
 *   image: "https://example.com/momo.png",
 *   ensName: "momo.example.eth",
 *   agent: { chainId: 1, agentId: 57013n }
 * })
 *
 * file.services?.[0]?.endpoint // => "momo.example.eth"
 * file.registrations?.[0]?.agentRegistry // => "eip155:1:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432"
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const make = (options: make.Options): AgentFile => internal.make(options)

/**
 * Types of `AgentFile.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `AgentFile.get` reads.
   *
   * @stability unstable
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
   * Options for `AgentFile.get`.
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
   * What `AgentFile.get` fails with.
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
 * Loads the file an NFT's agent publishes now, or `null` when the NFT has no agent or the agent has no file.
 *
 * **Details**
 *
 * - It reads `tokenURI` on the ERC-8217 adapter, and loads what is there.
 * - It loads `https:`, `ipfs:`, `ar:` and `data:` URLs, up to 256 KB, and waits 10 seconds at most.
 * - A file that does not load rejects with `AgentError` (`FileUnavailable`), and one that is no agent file with
 *   `FileInvalid`.
 *
 * **Gotchas**
 *
 * - Whoever holds the NFT chose the URL. On a server, give the client a `fetch` that refuses private addresses.
 * - Nothing in the file is proven. `Name.get` checks its ENS name.
 *
 * **Example** (Loading an agent's file)
 *
 * ```ts
 * import { AgentFile } from "@awakened-fun/sdk"
 *
 * const file = await AgentFile.get(awakened, { nft })
 * file?.name
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<AgentFile | null> =>
  run(loading.get(awakened, options), options)

/**
 * Reads an agent's file from JSON text, or from JSON already parsed.
 *
 * **Details**
 *
 * It fails with `AgentError` (`FileInvalid`) when the text is not a JSON object, or a field the standard names has
 * another type. A missing field is fine, and unknown fields are kept.
 *
 * **Example** (Reading a file)
 *
 * ```ts import.meta.vitest
 * import { AgentFile } from "@awakened-fun/sdk"
 * import { Result } from "effect"
 *
 * const file = Result.getOrThrow(AgentFile.parse(`{ "name": "Momo", "mood": "calm" }`))
 *
 * file.name // => "Momo"
 * file.mood // => "calm"
 * Result.isFailure(AgentFile.parse("<html>")) // => true
 * ```
 *
 * @see parseUnsafe
 * @stability unstable
 * @category decoding
 * @since 0.1.0
 */
export const parse = (input: unknown): Result.Result<AgentFile, AgentError.AgentError> => internal.parse(input)

/**
 * Reads an agent's file from JSON, throwing when it is not one.
 *
 * **Gotchas**
 *
 * - Throws `AgentError` (`FileInvalid`) for the input `AgentFile.parse` fails on.
 *
 * **Example** (Reading a file)
 *
 * ```ts import.meta.vitest
 * import { AgentFile } from "@awakened-fun/sdk"
 *
 * AgentFile.parseUnsafe({ name: "Momo" }).name // => "Momo"
 * ```
 *
 * @see parse
 * @stability unstable
 * @category decoding
 * @since 0.1.0
 */
export const parseUnsafe = (input: unknown): AgentFile => Result.getOrThrow(parse(input))

/**
 * The file as a `data:` URL, to keep it fully onchain: pass it as `fileUrl` to `Identity.register`.
 *
 * **Gotchas**
 *
 * Storing it costs gas for every byte. Keep the description short, and give `image` a URL instead of a picture.
 *
 * **Example** (A file without a server)
 *
 * ```ts import.meta.vitest
 * import { AgentFile } from "@awakened-fun/sdk"
 *
 * AgentFile.toDataUrl({ name: "Momo" }) // => "data:application/json;base64,eyJuYW1lIjoiTW9tbyJ9"
 * ```
 *
 * @stability unstable
 * @category encoding
 * @since 0.1.0
 */
export const toDataUrl = (file: AgentFile): string => internal.toDataUrl(file)
