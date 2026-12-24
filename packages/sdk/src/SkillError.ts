/**
 * Failures about a skill that an NFT carries (ERC-8338).
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Data from "effect/Data"
import * as Predicate from "effect/Predicate"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/errors/awakenedError.ts"

const TypeId = "~@awakened-fun/sdk/SkillError" as const

/**
 * The contract has no skill with this token ID, or it is no contract for skills.
 *
 * **Details**
 *
 * Code `SKILL_NOT_FOUND`. Retrying fails the same way. A skill that somebody burned never comes back.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class SkillNotFound extends Data.TaggedError("SkillNotFound")<
  AwakenedError.ReasonFields & { readonly tokenId: bigint }
> {
  readonly code = "SKILL_NOT_FOUND"
  readonly isRetryable: boolean = false
  readonly hint: string = "Check the contract, the token ID and the chain."
  override get message(): string {
    return internal.withDetail(`There is no skill ${this.tokenId} in this contract`, this.detail)
  }
}

/**
 * A server did not answer with the skill's package, or with its document.
 *
 * **Details**
 *
 * Code `SKILL_UNAVAILABLE`. Retrying can succeed. IPFS has a file only as long as somebody keeps it there.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class SkillUnavailable extends Data.TaggedError("SkillUnavailable")<
  AwakenedError.ReasonFields & { readonly url: string; readonly status?: number | undefined }
> {
  readonly code = "SKILL_UNAVAILABLE"
  readonly isRetryable: boolean = true
  readonly hint: string = "Try again, or set `gateways.ipfs` to a gateway that has the skill's files."
  override get message(): string {
    return internal.withDetail(
      `The skill at ${this.url} did not load${this.status === undefined ? "" : `: HTTP ${this.status}`}`,
      this.detail
    )
  }
}

/**
 * What was loaded is not what the skill's contract promises. The error does not carry it, and nobody should use it.
 *
 * **Details**
 *
 * Code `SKILL_NOT_VERIFIED`. `part` is `"package"` when the list of the skill's files has another hash or breaks a rule of
 * ERC-8338, and `"document"` when the main document does. Retrying can succeed when the server was wrong, or when the skill
 * changed at that moment.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class SkillNotVerified extends Data.TaggedError("SkillNotVerified")<
  AwakenedError.ReasonFields & { readonly part: "document" | "package" }
> {
  readonly code = "SKILL_NOT_VERIFIED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Do not use the skill. Try another `gateways.ipfs` if you trust its publisher."
  override get message(): string {
    return internal.withDetail(`The skill's ${this.part} is not the one its contract promises`, this.detail)
  }
}

/**
 * The skill's document is encrypted. The SDK has no keys and does not look for any.
 *
 * **Details**
 *
 * Code `SKILL_ENCRYPTED`. Retrying fails the same way. The skill's publisher says who can read it, and how.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class SkillEncrypted extends Data.TaggedError("SkillEncrypted")<AwakenedError.ReasonFields> {
  readonly code = "SKILL_ENCRYPTED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Ask the skill's publisher how to read it."
  override get message(): string {
    return internal.withDetail("The skill's document is encrypted", this.detail)
  }
}

/**
 * Why a `SkillError` failed.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Reason = SkillEncrypted | SkillNotFound | SkillNotVerified | SkillUnavailable

/**
 * A failure about a skill.
 *
 * **Details**
 *
 * `reason` says which failure it is. Narrow on `reason._tag` (or `code`), or use `Effect.catchReason` in the
 * Effect API. The context fields say where it happened, when known.
 *
 * **Example** (Trying again when it can help)
 *
 * ```ts import.meta.vitest
 * import { SkillError, SkillUnavailable } from "@awakened-fun/sdk/SkillError"
 *
 * const reason = new SkillUnavailable({ url: "https://ipfs.filebase.io/ipfs/bafy", status: 504 })
 * const error = new SkillError({ reason })
 *
 * error.shortMessage // => "The skill at https://ipfs.filebase.io/ipfs/bafy did not load: HTTP 504"
 * error.isRetryable // => true
 * ```
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class SkillError extends Data.TaggedError("SkillError")<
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
    return internal.docsPath("SkillError")
  }

  get docsUrl(): string {
    return internal.docsUrl("SkillError")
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
 * Checks whether a value is a `SkillError`, from any copy of the package.
 *
 * @stability unstable
 * @category guards
 * @since 0.1.0
 */
export const isSkillError = (u: unknown): u is SkillError => Predicate.hasProperty(u, TypeId)
