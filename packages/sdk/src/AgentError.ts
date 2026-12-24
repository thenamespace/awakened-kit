/**
 * Failures about an agent: its identity, the NFT it belongs to and its file.
 *
 * @stability stable
 * @since 0.1.0
 */
import * as Predicate from "effect/Predicate"
import type { Address } from "viem"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/errors/awakenedError.ts"
import type * as Nft from "./Nft.ts"

const TypeId = "~@awakened-fun/sdk/AgentError" as const

/**
 * The NFT already has an agent, so registering it again would make a second one. Nothing was sent.
 *
 * **Details**
 *
 * Code `ALREADY_REGISTERED`. Retrying fails the same way. `agentId` is the NFT's agent, the newest when it has several.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class AlreadyRegistered
  extends internal.reason("AlreadyRegistered")<AwakenedError.ReasonFields & { readonly agentId: bigint }>
{
  readonly code = "ALREADY_REGISTERED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Use the agent it has: `Identity.get` reads it."
  override get message(): string {
    return internal.withDetail(`The NFT already has an agent, ${this.agentId}`, this.detail)
  }
}

/**
 * The NFT has no agent, or the given agent is not the NFT's.
 *
 * **Details**
 *
 * Code `NOT_REGISTERED`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class NotRegistered extends internal.reason("NotRegistered")<
  AwakenedError.ReasonFields & { readonly agentId?: bigint | undefined }
> {
  readonly code = "NOT_REGISTERED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Give the NFT an agent with `Identity.register` first."
  override get message(): string {
    return internal.withDetail(
      this.agentId === undefined ? "The NFT has no agent" : `The NFT has no agent ${this.agentId}`,
      this.detail
    )
  }
}

/**
 * Somebody else registered an agent first and got the ID this send counted on. Nothing changed for the writes that
 * needed it.
 *
 * **Details**
 *
 * Code `AGENT_ID_TAKEN`. Retrying can succeed. A send that registers an agent and changes it too has to guess the
 * agent's ID. In one atomic batch nothing landed, and the same send can be repeated. Without batches the agent may be
 * registered by now, so send the other writes alone.
 *
 * With `changedAgentId` the send landed, and retrying fails: the expected ID went to another agent of the same sender,
 * which got the changes. That happens when two sends each register an agent and change it. Change both agents again.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class AgentIdTaken extends internal.reason("AgentIdTaken")<
  AwakenedError.ReasonFields & {
    /** The NFT's agent, when the send registered it. */
    readonly agentId?: bigint | undefined
    /** The sender's other agent, which got the changes meant for this one. */
    readonly changedAgentId?: bigint | undefined
  }
> {
  readonly code = "AGENT_ID_TAKEN"
  get isRetryable(): boolean {
    return this.changedAgentId === undefined
  }
  get hint(): string {
    return this.changedAgentId === undefined
      ? "Send again. If the agent was registered already, leave `Identity.register` out."
      : `Send the changes for agent ${this.agentId} again, without \`Identity.register\`, and restore agent ${this.changedAgentId}.`
  }
  override get message(): string {
    return internal.withDetail(
      this.changedAgentId === undefined
        ? "Another agent was registered first and took the expected ID"
        : `The changes meant for agent ${this.agentId} went to agent ${this.changedAgentId}`,
      this.detail
    )
  }
}

/**
 * The sender does not hold the NFT, and is no delegate its holder allowed. Nothing was sent.
 *
 * **Details**
 *
 * Code `NOT_HOLDER`. Retrying fails the same way until the sender holds the NFT.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class NotHolder extends internal.reason("NotHolder")<
  AwakenedError.ReasonFields & {
    readonly sender: Address
    /** Who holds the NFT; `undefined` for a token with many holders. */
    readonly holder?: Address | undefined
  }
> {
  readonly code = "NOT_HOLDER"
  readonly isRetryable: boolean = false
  readonly hint: string = "Send from the account that holds the NFT, or from a delegate it allowed."
  override get message(): string {
    return internal.withDetail(
      this.holder === undefined
        ? `${this.sender} does not hold the NFT`
        : `${this.sender} does not hold the NFT; ${this.holder} does`,
      this.detail
    )
  }
}

/**
 * The sender would rate an agent of its own: it holds the NFT, or is the NFT's wallet. Nothing was sent.
 *
 * **Details**
 *
 * Code `OWN_AGENT`. Retrying fails the same way until somebody else holds the NFT. The contracts would take the rating,
 * because they only know the adapter as the agent's owner.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class OwnAgent extends internal.reason("OwnAgent")<AwakenedError.ReasonFields & { readonly sender: Address }> {
  readonly code = "OWN_AGENT"
  readonly isRetryable: boolean = false
  readonly hint: string = "Only somebody else can rate an agent. The holder can answer with `Reviews.comment`."
  override get message(): string {
    return internal.withDetail(`${this.sender} cannot rate its own agent`, this.detail)
  }
}

/**
 * The contract is not an ERC-721, ERC-1155 or ERC-6909 token, so the NFT cannot have an agent. CryptoPunks are one
 * example: a wrapped one works.
 *
 * **Details**
 *
 * Code `TOKEN_NOT_SUPPORTED`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class TokenNotSupported
  extends internal.reason("TokenNotSupported")<AwakenedError.ReasonFields & { readonly address: Address }>
{
  readonly code = "TOKEN_NOT_SUPPORTED"
  readonly isRetryable: boolean = false
  readonly hint: string =
    "Check the contract address and its chain. Pass `standard` for a token that does not say what it is."
  override get message(): string {
    return internal.withDetail(`${this.address} is not an ERC-721, ERC-1155 or ERC-6909 token`, this.detail)
  }
}

/**
 * The ERC-721 contract has no token with this ID: it was never minted, or was burned.
 *
 * **Details**
 *
 * Code `TOKEN_NOT_FOUND`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class TokenNotFound
  extends internal.reason("TokenNotFound")<AwakenedError.ReasonFields & { readonly tokenId: bigint }>
{
  readonly code = "TOKEN_NOT_FOUND"
  readonly isRetryable: boolean = false
  readonly hint: string = "Check the token ID."
  override get message(): string {
    return internal.withDetail(`Nobody holds token ${this.tokenId}`, this.detail)
  }
}

/**
 * The NFT cannot have a wallet or a delegate, because many people can hold it at once: it is an ERC-1155 or ERC-6909 token.
 * Its agent works without them.
 *
 * **Details**
 *
 * Code `NO_SINGLE_OWNER`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class NoSingleOwner
  extends internal.reason("NoSingleOwner")<AwakenedError.ReasonFields & { readonly standard: Nft.Standard }>
{
  readonly code = "NO_SINGLE_OWNER"
  readonly isRetryable: boolean = false
  readonly hint: string = "Leave the wallet and delegates out, and pass `to` when you set the payment address."
  override get message(): string {
    return internal.withDetail(
      `An ${this.standard.toUpperCase()} token can have many holders, so it has no wallet and no delegates`,
      this.detail
    )
  }
}

/**
 * The address that should receive the agent's payments did not agree to it with a valid signature. Nothing was sent.
 *
 * **Details**
 *
 * Code `SIGNATURE_REQUIRED`. Retrying fails the same way. The sender signs for its own address, and the NFT's holder for
 * the NFT's wallet. Any other address needs `signer`. `address` is missing when the send sets several.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class SignatureRequired
  extends internal.reason("SignatureRequired")<AwakenedError.ReasonFields & { readonly address?: Address | undefined }>
{
  readonly code = "SIGNATURE_REQUIRED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Pass an account that can sign for the address as `signer`."
  override get message(): string {
    return internal.withDetail(
      `${this.address ?? "The payment address"} has to sign before it can receive the agent's payments`,
      this.detail
    )
  }
}

/**
 * The signature for the payment address was too old when the transaction ran: the contract takes it for 4 minutes.
 * Nothing changed.
 *
 * **Details**
 *
 * Code `SIGNATURE_EXPIRED`. Retrying can succeed: it asks for a new signature.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class SignatureExpired extends internal.reason("SignatureExpired")<AwakenedError.ReasonFields> {
  readonly code = "SIGNATURE_EXPIRED"
  readonly isRetryable: boolean = true
  readonly hint: string = "Send again, and approve both prompts within 4 minutes."
  override get message(): string {
    return internal.withDetail("The signature for the payment address expired", this.detail)
  }
}

/**
 * The agent has no ERC-8004 file: what its URL gives is not JSON, a field has the wrong type, it is larger than 256 KB,
 * or the URL is of a kind the SDK does not load.
 *
 * **Details**
 *
 * Code `FILE_INVALID`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class FileInvalid extends internal.reason("FileInvalid")<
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
 * The agent's file did not load: a network failure, a timeout, or an HTTP error.
 *
 * **Details**
 *
 * Code `FILE_UNAVAILABLE`. Retrying can succeed.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class FileUnavailable extends internal.reason("FileUnavailable")<
  AwakenedError.ReasonFields & { readonly url: string; readonly status?: number | undefined }
> {
  readonly code = "FILE_UNAVAILABLE"
  readonly isRetryable: boolean = true
  readonly hint: string = "Retry later. For a file on IPFS or Arweave, set `gateways` to one of your own."
  override get message(): string {
    const status = this.status === undefined ? "" : ` (HTTP ${this.status})`

    return internal.withDetail(`The agent's file at ${this.url} did not load${status}`, this.detail)
  }
}

/**
 * The app's `upload` did not give the URL of the agent's file. Nothing was sent.
 *
 * **Details**
 *
 * Code `FILE_UPLOAD_FAILED`. Retrying can succeed. `cause` is what `upload` rejected with.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class FileUploadFailed extends internal.reason("FileUploadFailed")<AwakenedError.ReasonFields> {
  readonly code = "FILE_UPLOAD_FAILED"
  readonly isRetryable: boolean = true
  readonly hint: string = "Look at `cause`. Without `upload` the file is stored onchain."
  override get message(): string {
    return internal.withDetail("The agent's file could not be uploaded", this.detail)
  }
}

/**
 * The reason behind an `AgentError`.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Reason =
  | AlreadyRegistered
  | NotRegistered
  | AgentIdTaken
  | NotHolder
  | OwnAgent
  | TokenNotSupported
  | TokenNotFound
  | NoSingleOwner
  | SignatureRequired
  | SignatureExpired
  | FileInvalid
  | FileUnavailable
  | FileUploadFailed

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
 * import { AgentError } from "@awakened-fun/sdk"
 *
 * const error = new AgentError.AgentError({ reason: new AgentError.FileInvalid({ detail: "it is not JSON" }) })
 *
 * error.code // => "FILE_INVALID"
 * error.shortMessage // => "The agent's file cannot be read: it is not JSON"
 * ```
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class AgentError extends internal.family("AgentError")<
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
 * @stability stable
 * @category guards
 * @since 0.1.0
 */
export const isAgentError = (u: unknown): u is AgentError => Predicate.hasProperty(u, TypeId)
