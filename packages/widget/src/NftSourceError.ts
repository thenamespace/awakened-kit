/**
 * Why a source could not list somebody's NFTs.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Data from "effect/Data"

/**
 * What went wrong. Codes stay the same between versions, and messages do not.
 *
 * **Details**
 *
 * - `CHAIN_NOT_SUPPORTED`: the source does not have the chain, or the client cannot reach it.
 * - `COLLECTIONS_REQUIRED`: the source reads chosen collections only, and there are none.
 * - `COLLECTION_NOT_LISTABLE`: the collection's contract cannot say what an account holds.
 * - `KEY_REJECTED`: the provider does not accept the API key, for this chain or this website.
 * - `RATE_LIMITED`: there were too many requests.
 * - `REQUEST_REJECTED`: the provider refused the request for another reason.
 * - `RESPONSE_INVALID`: the answer does not have the right shape. `detail` names the field.
 * - `SOURCE_UNAVAILABLE`: the source did not answer.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Code =
  | "CHAIN_NOT_SUPPORTED"
  | "COLLECTIONS_REQUIRED"
  | "COLLECTION_NOT_LISTABLE"
  | "KEY_REJECTED"
  | "RATE_LIMITED"
  | "REQUEST_REJECTED"
  | "RESPONSE_INVALID"
  | "SOURCE_UNAVAILABLE"

const summaries: Readonly<Record<Code, string>> = {
  CHAIN_NOT_SUPPORTED: "cannot list NFTs on this chain",
  COLLECTIONS_REQUIRED: "only lists chosen collections, and there are none",
  COLLECTION_NOT_LISTABLE: "cannot list this collection, because its contract does not say what an account holds",
  KEY_REJECTED: "did not accept the API key",
  RATE_LIMITED: "is rate limiting requests",
  REQUEST_REJECTED: "refused the request",
  RESPONSE_INVALID: "answered with something that is not a list of NFTs",
  SOURCE_UNAVAILABLE: "did not answer"
}

const hints: Readonly<Record<Code, string>> = {
  CHAIN_NOT_SUPPORTED: "Choose a source that has the chain, or leave the chain out.",
  COLLECTIONS_REQUIRED: "Pass `collections`, or a source that lists any NFT, such as `NftSource.alchemy`.",
  COLLECTION_NOT_LISTABLE: "Use a source that reads an index for it, such as `NftSource.alchemy`.",
  KEY_REJECTED: "Check the key, the chains it is enabled for, and the websites it may be used on.",
  RATE_LIMITED: "Try again later.",
  REQUEST_REJECTED: "The detail says what was refused.",
  RESPONSE_INVALID: "Compare the answer with `OwnedNft`. The detail names the field that is wrong.",
  SOURCE_UNAVAILABLE: "Try again."
}

/**
 * A source could not list somebody's NFTs. `code` says why.
 *
 * **Details**
 *
 * It never has an API key in it, also when the key is part of the URL.
 *
 * **Example** (Reading a failure)
 *
 * ```ts import.meta.vitest
 * import { NftSourceError } from "@awakened-fun/widget"
 *
 * const error = new NftSourceError.NftSourceError({ code: "RATE_LIMITED", source: "alchemy", status: 429 })
 *
 * error.message // => "alchemy is rate limiting requests (HTTP 429)"
 * error.isRetryable // => true
 * ```
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class NftSourceError extends Data.TaggedError("NftSourceError")<{
  readonly code: Code
  /** The id of the source that failed. */
  readonly source: string
  readonly chainId?: number | undefined
  /** The HTTP status of the answer, when there was one. */
  readonly status?: number | undefined
  readonly detail?: string | undefined
  readonly cause?: unknown
}> {
  /** Whether the same call can work later. */
  get isRetryable(): boolean {
    return this.code === "RATE_LIMITED" || this.code === "SOURCE_UNAVAILABLE"
  }

  /** What to do about it. */
  get hint(): string {
    return hints[this.code]
  }

  override get message(): string {
    const status = this.status === undefined ? "" : ` (HTTP ${this.status})`

    return `${this.source} ${summaries[this.code]}${status}${this.detail === undefined ? "" : `: ${this.detail}`}`
  }
}
