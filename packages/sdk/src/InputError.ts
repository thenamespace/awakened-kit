/**
 * Failures in the values passed to a call: an NFT reference and other arguments.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Data from "effect/Data"
import * as Predicate from "effect/Predicate"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/errors/awakenedError.ts"

const TypeId = "~@awakened-fun/sdk/InputError" as const

/**
 * A part of an NFT reference cannot belong to an NFT.
 *
 * **Details**
 *
 * Code `INVALID_NFT`. `field` names the first part that is wrong and `input` is the value it had. Retrying fails the
 * same way.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class InvalidNft extends Data.TaggedError("InvalidNft")<
  AwakenedError.ReasonFields & { readonly field: "chainId" | "address" | "tokenId"; readonly input: unknown }
> {
  readonly code = "INVALID_NFT"
  readonly isRetryable: boolean = false
  readonly hint: string = "Pass a chain ID, a contract address with a correct checksum, and a token ID from 0 up."
  override get message(): string {
    return internal.withDetail(`${internal.describeInput(this.input)} is not a valid NFT ${this.field}`, this.detail)
  }
}

/**
 * The value is not an ERC-7930 interoperable address the SDK can encode or decode.
 *
 * **Details**
 *
 * Code `INVALID_INTEROP_ADDRESS`. Retrying fails the same way.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class InvalidInteropAddress
  extends Data.TaggedError("InvalidInteropAddress")<AwakenedError.ReasonFields & { readonly input: unknown }>
{
  readonly code = "INVALID_INTEROP_ADDRESS"
  readonly isRetryable: boolean = false
  readonly hint: string = "Pass ERC-7930 bytes, such as `0x00010000010114` followed by a 20-byte address."
  override get message(): string {
    return internal.withDetail(
      `${internal.describeInput(this.input)} is not a valid ERC-7930 interoperable address`,
      this.detail
    )
  }
}

/**
 * An argument other than an NFT is malformed, such as an unknown step id.
 *
 * **Details**
 *
 * Code `INVALID_ARGUMENT`. Retrying fails the same way.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class InvalidArgument extends Data.TaggedError("InvalidArgument")<
  AwakenedError.ReasonFields & { readonly argument: string; readonly input?: unknown }
> {
  readonly code = "INVALID_ARGUMENT"
  readonly isRetryable: boolean = false
  readonly hint: string = "Check the argument against the function's TSDoc."
  override get message(): string {
    return internal.withDetail(`${internal.describeInput(this.input)} is not a valid \`${this.argument}\``, this.detail)
  }
}

/**
 * The reason behind a `InputError`.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Reason =
  | InvalidNft
  | InvalidInteropAddress
  | InvalidArgument

/**
 * A value passed to the call is invalid. Change the input; retrying the same call fails the same way.
 *
 * **Details**
 *
 * `reason` says which failure it is. Narrow on `reason._tag` (or `code`), or use `Effect.catchReason` in the
 * Effect API. The context fields say where it happened, when known.
 *
 * **Example** (Reading an invalid input)
 *
 * ```ts import.meta.vitest
 * import { InputError } from "@awakened-fun/sdk"
 *
 * const error = new InputError.InputError({ reason: new InputError.InvalidNft({ field: "chainId", input: 0 }) })
 *
 * error.code // => "INVALID_NFT"
 * error.shortMessage // => "0 is not a valid NFT chainId"
 * ```
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class InputError extends Data.TaggedError("InputError")<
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
    return internal.docsPath("InputError")
  }

  get docsUrl(): string {
    return internal.docsUrl("InputError")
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
 * Checks whether a value is a `InputError`, from any copy of the package.
 *
 * @stability unstable
 * @category guards
 * @since 0.1.0
 */
export const isInputError = (u: unknown): u is InputError => Predicate.hasProperty(u, TypeId)
