/**
 * Failures about an agent: its identity, the NFT it belongs to and its file.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Data from "effect/Data"
import * as Predicate from "effect/Predicate"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/errors/awakenedError.ts"

const TypeId = "~@awakened/sdk/AgentError" as const

/**
 * The text is not an ERC-8004 agent file: it is not JSON, or a field has the wrong type.
 *
 * **Details**
 *
 * Code `FILE_INVALID`. Retrying fails the same way.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class FileInvalid extends Data.TaggedError("FileInvalid")<
  AwakenedError.ReasonFields & { readonly url?: string | undefined }
> {
  readonly code = "FILE_INVALID"
  readonly isRetryable: boolean = false
  readonly hint: string = "The agent's holder can publish a corrected file with `Identity.setFileUrl`."
  override get message(): string {
    return internal.withDetail("The agent's file cannot be read", this.detail)
  }
}

/**
 * The reason behind an `AgentError`.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Reason = FileInvalid

/**
 * The call cannot be done for this agent or NFT. `isRetryable` says whether the same call can succeed later.
 *
 * **Details**
 *
 * `reason` says which failure it is. Narrow on `reason._tag` (or `code`), or use `Effect.catchReason` in the
 * Effect API. The context fields say where it happened, when known.
 *
 * **Example** (Reading an agent failure)
 *
 * ```ts import.meta.vitest
 * import { AgentError } from "@awakened/sdk"
 *
 * const error = new AgentError.AgentError({ reason: new AgentError.FileInvalid({ detail: "it is not JSON" }) })
 *
 * error.code // => "FILE_INVALID"
 * error.shortMessage // => "The agent's file cannot be read: it is not JSON"
 * ```
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class AgentError extends Data.TaggedError("AgentError")<
  { readonly reason: Reason } & AwakenedError.Context
> implements AwakenedError.Fields {
  readonly [TypeId]: typeof TypeId = TypeId
  readonly [internal.TypeId]: typeof internal.TypeId = internal.TypeId

  override readonly cause: Reason = this.reason

  get code(): Reason["code"] {
    return this.reason.code
  }

  get hint(): string {
    return this.reason.hint
  }

  get isRetryable(): boolean {
    return this.reason.isRetryable
  }

  get shortMessage(): string {
    return this.reason.message
  }

  get details(): string | undefined {
    return internal.details(this.reason)
  }

  get docsPath(): string {
    return internal.docsPath("AgentError")
  }

  get docsUrl(): string {
    return internal.docsUrl("AgentError")
  }

  get metaMessages(): ReadonlyArray<string> {
    return internal.metaMessages(this)
  }

  get version(): string {
    return internal.version
  }

  override get message(): string {
    return internal.render(this)
  }
}

/**
 * Checks whether a value is an `AgentError`, from any copy of the package.
 *
 * @stability unstable
 * @category guards
 * @since 0.1.0
 */
export const isAgentError = (u: unknown): u is AgentError => Predicate.hasProperty(u, TypeId)
