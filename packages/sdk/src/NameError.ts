/**
 * Failures about an agent's ENS name: how it is written, and what the app's issuer says about it.
 *
 * @stability stable
 * @since 0.1.0
 */
import * as Predicate from "effect/Predicate"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/errors/awakenedError.ts"

const TypeId = "~@awakened-fun/sdk/NameError" as const

/**
 * The text is not a name or label ENS accepts, or not in its clean form (ENSIP-15). `suggestion` is the clean form, when
 * there is one: ask the user before you use it.
 *
 * **Details**
 *
 * Code `INVALID_NAME`. Retrying fails the same way. `Momo` has the suggestion `momo`. A label is one part of a name, without dots.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class InvalidName extends internal.reason("InvalidName")<
  AwakenedError.ReasonFields & { readonly input: string; readonly suggestion?: string | undefined }
> {
  readonly code = "INVALID_NAME"
  readonly isRetryable: boolean = false
  get hint(): string {
    return this.suggestion === undefined
      ? "Ask for another name."
      : "Use the name in `suggestion`, or ask for another one."
  }
  override get message(): string {
    return internal.withDetail(
      this.suggestion === undefined
        ? `${internal.describeInput(this.input)} is not a valid ENS name`
        : `${internal.describeInput(this.input)} is not in ENS's clean form, ${this.suggestion}`,
      this.detail
    )
  }
}

/**
 * Somebody else has the name. An issuer throws this one itself.
 *
 * **Details**
 *
 * Code `LABEL_TAKEN`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class LabelTaken extends internal.reason("LabelTaken")<AwakenedError.ReasonFields & { readonly label: string }> {
  readonly code = "LABEL_TAKEN"
  readonly isRetryable: boolean = false
  readonly hint: string = "Ask for another label. `Name.check` says which are free."
  override get message(): string {
    return internal.withDetail(`The name ${this.label} is taken`, this.detail)
  }
}

/**
 * The app's issuer failed, or answered with something the SDK cannot read. Its own error is the `cause`.
 *
 * **Details**
 *
 * Code `ISSUER_FAILED`. Retrying can succeed. The agent keeps its identity.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class IssuerFailed
  extends internal.reason("IssuerFailed")<AwakenedError.ReasonFields & { readonly method: "find" | "check" | "issue" }>
{
  readonly code = "ISSUER_FAILED"
  readonly isRetryable: boolean = true
  readonly hint: string =
    "Look at `cause`. If the issuer already stored the name, asking again for the same label must succeed."
  override get message(): string {
    return internal.withDetail(`The name issuer failed in ${this.method}`, this.detail)
  }
}

/**
 * A name request does not prove that its sender may name the agent: it is malformed, unsigned, too old, or signed by
 * somebody else.
 *
 * **Details**
 *
 * Code `REQUEST_INVALID`. Retrying the same request fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class RequestInvalid extends internal.reason("RequestInvalid")<AwakenedError.ReasonFields> {
  readonly code = "REQUEST_INVALID"
  readonly isRetryable: boolean = false
  readonly hint: string = "Answer the request with an error, and issue nothing."
  override get message(): string {
    return internal.withDetail("The name request cannot be trusted", this.detail)
  }
}

/**
 * The sender cannot write the name's records: another account manages it, or its resolver takes no records. Nothing was
 * sent.
 *
 * **Details**
 *
 * Code `NAME_NOT_WRITABLE`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class NameNotWritable
  extends internal.reason("NameNotWritable")<AwakenedError.ReasonFields & { readonly ensName?: string | undefined }>
{
  readonly code = "NAME_NOT_WRITABLE"
  readonly isRetryable: boolean = false
  readonly hint: string = "Send from the account that manages the name. If it has no resolver, set one in the ENS app."
  override get message(): string {
    return internal.withDetail(`The records of ${this.ensName ?? "the name"} cannot be written`, this.detail)
  }
}

/**
 * The reason behind a `NameError`.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Reason = InvalidName | LabelTaken | IssuerFailed | RequestInvalid | NameNotWritable

/**
 * The agent's name could not be read, checked or issued. `isRetryable` says whether the same call can succeed later.
 *
 * **Details**
 *
 * `reason` says which failure it is. Narrow on `reason._tag` (or `code`), or use `Effect.catchReason` in the
 * Effect API. The context fields say where it happened, when known.
 *
 * **Example** (Telling the user that a name is taken)
 *
 * ```ts import.meta.vitest
 * import { NameError } from "@awakened-fun/sdk"
 *
 * const error = new NameError.NameError({ reason: new NameError.LabelTaken({ label: "momo" }) })
 *
 * error.code // => "LABEL_TAKEN"
 * error.shortMessage // => "The name momo is taken"
 * ```
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class NameError extends internal.family("NameError")<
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
    return internal.docsPath("NameError")
  }

  get docsUrl(): string {
    return internal.docsUrl("NameError")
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
 * Checks whether a value is an `NameError`, from any copy of the package.
 *
 * @stability stable
 * @category guards
 * @since 0.1.0
 */
export const isNameError = (u: unknown): u is NameError => Predicate.hasProperty(u, TypeId)
