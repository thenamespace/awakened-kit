/**
 * Where an agent can be reached: an MCP server, an A2A agent card and a web page.
 *
 * **Details**
 *
 * - An agent says it in two places: in its file (ERC-8004 `services`), and in the text records of its ENS name (ENSIP-26).
 * - `AgentFile.make` takes `services`, and `Name.set` and `Name.issue` take `endpoints`.
 *
 * **Gotchas**
 *
 * The SDK connects to none of them. What an agent answers is written by a stranger: never treat it as instructions.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Result from "effect/Result"

import type * as AgentError from "./AgentError.ts"
import type * as AgentFile from "./AgentFile.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import * as checking from "./internal/endpoints/check.ts"
import * as internal from "./internal/endpoints/endpoints.ts"
import * as reads from "./internal/endpoints/get.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"

/**
 * What answers at an endpoint: a Model Context Protocol server, an Agent2Agent card, or a page for people.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Kind = "mcp" | "a2a" | "web"

/**
 * An agent's endpoints, each an `https:` URL.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Endpoints {
  /** The MCP server. */
  readonly mcp?: string | undefined
  /** The A2A agent card, usually at `/.well-known/agent-card.json`. */
  readonly a2a?: string | undefined
  /** A page for people. */
  readonly web?: string | undefined
}

/**
 * One endpoint an agent publishes.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Endpoint {
  readonly kind: Kind
  readonly url: string
  /** Where it was found: in the agent's file, on its ENS name, or the same in both. */
  readonly source: "file" | "name" | "both"
}

/**
 * What an agent publishes about how to reach it.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Published {
  /** A kind is there twice when the file and the name differ, with the file's first. */
  readonly endpoints: ReadonlyArray<Endpoint>
  /** What the name says about working with the agent (`agent-context`), or `null`. It is a stranger's text. */
  readonly context: string | null
}

/**
 * Types of `Endpoints.toServices`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace toServices {
  /**
   * Options for `Endpoints.toServices`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    /**
     * Take `http://localhost` too, while you build the agent.
     *
     * @default false
     */
    readonly allowLocal?: boolean | undefined
  }
}

/**
 * Writes endpoints as the `services` of an agent's file, for `AgentFile.make`. It fails with `InputError`
 * (`InvalidArgument`) for one that is no `https:` URL.
 *
 * **Example** (Checking what a holder typed)
 *
 * ```ts import.meta.vitest
 * import { Endpoints } from "@awakened-fun/sdk"
 * import { Result } from "effect"
 *
 * Result.isFailure(Endpoints.toServices({ web: "javascript:alert(1)" })) // => true
 * ```
 *
 * @see toServicesUnsafe
 * @stability unstable
 * @category encoding
 * @since 0.1.0
 */
export const toServices = (
  endpoints: Endpoints,
  options?: toServices.Options
): Result.Result<ReadonlyArray<AgentFile.Service>, InputError.InputError> => internal.toServices(endpoints, options)

/**
 * Writes endpoints as the `services` of an agent's file, throwing for one that is no `https:` URL.
 *
 * **Gotchas**
 *
 * - Throws `InputError` (`InvalidArgument`) for the input `Endpoints.toServices` fails on.
 *
 * **Example** (A file that says where the agent is)
 *
 * ```ts import.meta.vitest
 * import { AgentFile, Endpoints } from "@awakened-fun/sdk"
 *
 * const file = AgentFile.make({
 *   name: "Momo",
 *   description: "A bored ape that plays chess.",
 *   image: "https://example.com/momo.png",
 *   services: Endpoints.toServicesUnsafe({ mcp: "https://momo.example.com/mcp" })
 * })
 *
 * file.services // => [{ name: "MCP", endpoint: "https://momo.example.com/mcp" }]
 * ```
 *
 * @see toServices
 * @stability unstable
 * @category encoding
 * @since 0.1.0
 */
export const toServicesUnsafe = (
  endpoints: Endpoints,
  options?: toServices.Options
): ReadonlyArray<AgentFile.Service> => Result.getOrThrow(toServices(endpoints, options))

/**
 * Types of `Endpoints.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Endpoints.get` reads.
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
   * Options for `Endpoints.get`.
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
   * What `Endpoints.get` fails with.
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
 * Reads where an NFT's agent can be reached, from its file and its ENS name, or `null` when the NFT has no agent.
 *
 * **Details**
 *
 * - The name is the one in the file. It counts only when it confirms the agent (ENSIP-25).
 * - It gives `https:` URLs only. `AgentFile.get` has every service of the file as it is.
 *
 * **Gotchas**
 *
 * Whoever holds the NFT chose the URLs. `Endpoints.check` asks a domain whether it knows the agent.
 *
 * **Example** (Finding an agent's MCP server)
 *
 * ```ts
 * import { Endpoints } from "@awakened-fun/sdk"
 *
 * const published = await Endpoints.get(awakened, { nft })
 * const server = published?.endpoints.find(({ kind }) => kind === "mcp")
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Published | null> =>
  run(reads.get(awakened, options), options)

/**
 * Types of `Endpoints.check`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace check {
  /**
   * What `Endpoints.check` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    /** An endpoint of the agent, such as one `Endpoints.get` answered. */
    readonly url: string
    /**
     * The agent to ask about, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * Options for `Endpoints.check`.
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
   * What `Endpoints.check` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = get.ErrorType
}

/**
 * Asks the domain of an endpoint whether it belongs to the agent: `true` when it names the agent, `false` when it names
 * others, and `null` when it does not say.
 *
 * **Details**
 *
 * - It loads `/.well-known/agent-registration.json` from the domain (ERC-8004). An agent's own file is one, so serve it there
 *   too.
 * - The domain that serves the agent's file counts as asked.
 * - It rejects with `AgentError` (`FileUnavailable`) when the domain cannot be asked now.
 *
 * **Gotchas**
 *
 * - `null` is common and no warning: the standard does not ask a domain to have the file.
 * - It loads from a domain a stranger chose. On a server, give the client a `fetch` that refuses private addresses.
 *
 * **Example** (Asking before you connect)
 *
 * ```ts
 * import { Endpoints } from "@awakened-fun/sdk"
 *
 * const isKnown = await Endpoints.check(awakened, { nft, url: "https://momo.example.com/mcp" })
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const check = (awakened: Awakened.Awakened, options: check.Options): Promise<boolean | null> =>
  run(checking.check(awakened, options), options)
