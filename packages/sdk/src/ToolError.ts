/**
 * Failures about a tool for agents: its entry in the ERC-8257 registry, and its manifest.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Data from "effect/Data"
import * as Predicate from "effect/Predicate"
import type { Address } from "viem"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/errors/awakenedError.ts"
import type * as Tools from "./Tools.ts"

const TypeId = "~@awakened-fun/sdk/ToolError" as const

/**
 * The registry has no tool with this ID: nobody published it, or its creator removed it.
 *
 * **Details**
 *
 * Code `TOOL_NOT_FOUND`. Retrying fails the same way. A removed tool never comes back under its ID.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class ToolNotFound extends Data.TaggedError("ToolNotFound")<
  AwakenedError.ReasonFields & { readonly toolId?: bigint | undefined }
> {
  readonly code = "TOOL_NOT_FOUND"
  readonly isRetryable: boolean = false
  readonly hint: string = "Check the tool's ID and its chain: each chain counts its own tools."
  override get message(): string {
    return internal.withDetail(
      this.toolId === undefined ? "The registry has no such tool" : `The registry has no tool ${this.toolId}`,
      this.detail
    )
  }
}

/**
 * Only the account that published a tool can change it. Nothing was sent.
 *
 * **Details**
 *
 * Code `NOT_TOOL_CREATOR`. Retrying fails the same way. A tool an NFT's wallet published changes with
 * `via: NftWallet.via({ nft })`.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class NotToolCreator extends Data.TaggedError("NotToolCreator")<
  AwakenedError.ReasonFields & { readonly toolId: bigint; readonly creator: Address; readonly sender: Address }
> {
  readonly code = "NOT_TOOL_CREATOR"
  readonly isRetryable: boolean = false
  readonly hint: string = "Send from the tool's creator. When that is an NFT's wallet, send with `NftWallet.via`."
  override get message(): string {
    return internal.withDetail(
      `${this.creator} published tool ${this.toolId}, not ${this.sender}`,
      this.detail
    )
  }
}

/**
 * The server did not answer with the tool's manifest.
 *
 * **Details**
 *
 * Code `MANIFEST_UNAVAILABLE`. Retrying can succeed. A redirect counts as no answer, as ERC-8257 asks.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class ManifestUnavailable extends Data.TaggedError("ManifestUnavailable")<
  AwakenedError.ReasonFields & { readonly url: string; readonly status?: number | undefined }
> {
  readonly code = "MANIFEST_UNAVAILABLE"
  readonly isRetryable: boolean = true
  readonly hint: string = "Try again. If it is your tool, serve the manifest at this URL, without a redirect."
  override get message(): string {
    return internal.withDetail(
      `The tool's manifest at ${this.url} did not load${this.status === undefined ? "" : `: HTTP ${this.status}`}`,
      this.detail
    )
  }
}

/**
 * The tool failed one of ERC-8257's checks, so nobody should use it. `check` says which.
 *
 * **Details**
 *
 * Code `MANIFEST_NOT_VERIFIED`. Retrying fails the same way until the creator repairs the tool. The hash can also differ for a
 * moment, when the creator changes the file and the registry one after the other.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class ManifestNotVerified extends Data.TaggedError("ManifestNotVerified")<
  AwakenedError.ReasonFields & { readonly url: string; readonly check: Tools.Check }
> {
  readonly code = "MANIFEST_NOT_VERIFIED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Do not use the tool. If it is yours, publish what the server has with `Tools.update`."
  override get message(): string {
    return internal.withDetail(`${failedChecks[this.check]} (${this.url})`, this.detail)
  }
}

const failedChecks: Readonly<Record<Tools.Check, string>> = {
  url: "The tool's manifest is not where its own domain has to have it",
  manifest: "The tool's manifest is not one of ERC-8257",
  hash: "The tool's manifest is not the one its creator published",
  creator: "The tool's manifest names another creator"
}

/**
 * Why a `ToolError` failed.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Reason = ManifestNotVerified | ManifestUnavailable | NotToolCreator | ToolNotFound

/**
 * A failure about a tool for agents.
 *
 * **Details**
 *
 * `reason` says which failure it is. Narrow on `reason._tag` (or `code`), or use `Effect.catchReason` in the
 * Effect API. The context fields say where it happened, when known.
 *
 * **Example** (Leaving a tool out that fails a check)
 *
 * ```ts import.meta.vitest
 * import { ToolError } from "@awakened-fun/sdk"
 *
 * const reason = new ToolError.ManifestNotVerified({ url: "https://example.com/tool.json", check: "hash" })
 * const error = new ToolError.ToolError({ reason })
 *
 * error.code // => "MANIFEST_NOT_VERIFIED"
 * error.isRetryable // => false
 * ```
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class ToolError extends Data.TaggedError("ToolError")<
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
    return internal.docsPath("ToolError")
  }

  get docsUrl(): string {
    return internal.docsUrl("ToolError")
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
 * Checks whether a value is a `ToolError`, from any copy of the package.
 *
 * @stability unstable
 * @category guards
 * @since 0.1.0
 */
export const isToolError = (u: unknown): u is ToolError => Predicate.hasProperty(u, TypeId)
