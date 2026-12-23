/**
 * The agent's file (ERC-8004): what the agent is called, what it looks like and where it can be reached.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"
import type * as Result from "effect/Result"

import type * as AgentError from "../AgentError.ts"
import * as Root from "../AgentFile.ts"
import * as loading from "../internal/agentFile/load.ts"
import { Awakened } from "./Awakened.ts"

/**
 * An agent's file, as its JSON is; see `AgentFile.AgentFile` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type AgentFile = Root.AgentFile

/**
 * One way to reach the agent.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Service = Root.Service

/**
 * An onchain identity a file names.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Registration = Root.Registration

/**
 * Makes an agent's file; see `AgentFile.make` in the Promise API.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const make: (options: Root.make.Options) => Root.AgentFile = Root.make

/**
 * Types of `AgentFile.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `AgentFile.get` fails with; see `AgentFile.get.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Loads the file an NFT's agent publishes now, or `null`; see `AgentFile.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Root.AgentFile | null, get.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => loading.get(awakened, options))

/**
 * Reads an agent's file from JSON; see `AgentFile.parse` in the Promise API.
 *
 * @stability unstable
 * @category decoding
 * @since 0.1.0
 */
export const parse: (input: unknown) => Result.Result<Root.AgentFile, AgentError.AgentError> = Root.parse

/**
 * Reads an agent's file from JSON, throwing when it is not one.
 *
 * @stability unstable
 * @category decoding
 * @since 0.1.0
 */
export const parseUnsafe: (input: unknown) => Root.AgentFile = Root.parseUnsafe

/**
 * The file as a `data:` URL, to keep it fully onchain; see `AgentFile.toDataUrl` in the Promise API.
 *
 * @stability unstable
 * @category encoding
 * @since 0.1.0
 */
export const toDataUrl: (file: Root.AgentFile) => string = Root.toDataUrl
