/**
 * Failures in how the Awakened client is set up: the chain, the deployments, the transports and the options.
 *
 * @stability stable
 * @since 0.1.0
 */
import * as Data from "effect/Data"
import * as Predicate from "effect/Predicate"
import type { Address } from "viem"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/errors/awakenedError.ts"

const TypeId = "~@awakened-fun/sdk/ConfigError" as const

/**
 * The SDK ships no contract addresses for the chain, and the options name none.
 *
 * **Details**
 *
 * Code `UNKNOWN_CHAIN`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class UnknownChain
  extends Data.TaggedError("UnknownChain")<AwakenedError.ReasonFields & { readonly chainId: number }>
{
  readonly code = "UNKNOWN_CHAIN"
  readonly isRetryable: boolean = false
  readonly hint: string = "Pass `deployments` for a chain the SDK ships no addresses for."
  override get message(): string {
    return internal.withDetail(`The agent contracts are not known on chain ${this.chainId}`, this.detail)
  }
}

/**
 * A deployment in `deployments` is invalid.
 *
 * **Details**
 *
 * Code `INVALID_DEPLOYMENT`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class InvalidDeployment
  extends Data.TaggedError("InvalidDeployment")<AwakenedError.ReasonFields & { readonly issues: ReadonlyArray<string> }>
{
  readonly code = "INVALID_DEPLOYMENT"
  readonly isRetryable: boolean = false
  readonly hint: string = "Fix the problems listed in `issues`; `Deployments.issues` lists them without throwing."
  override get message(): string {
    return internal.withDetail(`The deployment is invalid: ${this.issues.join("; ")}`, this.detail)
  }
}

/**
 * The client has no transport for a chain the call needs: none in `transports`, and no public RPC for it.
 *
 * **Details**
 *
 * Code `CHAIN_NOT_CONFIGURED`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class ChainNotConfigured
  extends Data.TaggedError("ChainNotConfigured")<AwakenedError.ReasonFields & { readonly chainId: number }>
{
  readonly code = "CHAIN_NOT_CONFIGURED"
  readonly isRetryable: boolean = false
  readonly hint: string =
    "Add a transport for the chain to `transports`. `publicRpc` covers only the main chain, Ethereum, Base, Robinhood Chain and Sepolia."
  override get message(): string {
    return internal.withDetail(`The client cannot reach chain ${this.chainId}`, this.detail)
  }
}

/**
 * A call reached an address with no code: usually a transport on another chain than the deployment.
 *
 * **Details**
 *
 * Code `CONTRACT_NOT_DEPLOYED`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class ContractNotDeployed extends Data.TaggedError("ContractNotDeployed")<
  AwakenedError.ReasonFields & { readonly address?: Address | undefined }
> {
  readonly code = "CONTRACT_NOT_DEPLOYED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Check that the transport's chain matches its deployment."
  override get message(): string {
    return internal.withDetail("No contract is deployed at the called address", this.detail)
  }
}

/**
 * The deployment, this version of the SDK, or the wallet does not offer a feature the call asked for, such as a
 * paymaster the wallet does not report.
 *
 * **Details**
 *
 * Code `UNSUPPORTED_ON_DEPLOYMENT`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class UnsupportedOnDeployment
  extends Data.TaggedError("UnsupportedOnDeployment")<AwakenedError.ReasonFields & { readonly feature: string }>
{
  readonly code = "UNSUPPORTED_ON_DEPLOYMENT"
  readonly isRetryable: boolean = false
  readonly hint: string = "Use a deployment or wallet that has the feature, or leave the option out."
  override get message(): string {
    return internal.withDetail(`${this.feature} is not available on this deployment`, this.detail)
  }
}

/**
 * A client or call option has a value the SDK cannot use, such as a viem client without a `chain`, or `paymaster` with
 * `mode: "sequential"`.
 *
 * **Details**
 *
 * Code `INVALID_OPTION`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class InvalidOption extends Data.TaggedError("InvalidOption")<
  AwakenedError.ReasonFields & { readonly option: string; readonly value?: unknown }
> {
  readonly code = "INVALID_OPTION"
  readonly isRetryable: boolean = false
  readonly hint: string = "Pass a value the option accepts; its TSDoc lists them."
  override get message(): string {
    return internal.withDetail(
      `${internal.describeInput(this.value)} is not a valid value for \`${this.option}\``,
      this.detail
    )
  }
}

/**
 * A read that only an indexer can answer was called on a client made with `indexer: null`.
 *
 * **Details**
 *
 * Code `INDEXER_NOT_CONFIGURED`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class IndexerNotConfigured extends Data.TaggedError("IndexerNotConfigured")<AwakenedError.ReasonFields> {
  readonly code = "INDEXER_NOT_CONFIGURED"
  readonly isRetryable: boolean = false
  readonly hint: string =
    "Leave out `indexer: null`, or pass an indexer to `Awakened.make`, such as `AdapterScan.make()`."
  override get message(): string {
    return internal.withDetail("The client has no indexer", this.detail)
  }
}

/**
 * The reason behind a `ConfigError`.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Reason =
  | UnknownChain
  | InvalidDeployment
  | ChainNotConfigured
  | ContractNotDeployed
  | UnsupportedOnDeployment
  | InvalidOption
  | IndexerNotConfigured

/**
 * The client's setup cannot serve the call. Fix the options passed to `Awakened.make`; retrying does not help.
 *
 * **Details**
 *
 * `reason` says which failure it is. Narrow on `reason._tag` (or `code`), or use `Effect.catchReason` in the
 * Effect API. The context fields say where it happened, when known.
 *
 * **Example** (Reading a setup failure)
 *
 * ```ts import.meta.vitest
 * import { ConfigError } from "@awakened-fun/sdk"
 *
 * const error = new ConfigError.ConfigError({ reason: new ConfigError.UnknownChain({ chainId: 10 }) })
 *
 * error.code // => "UNKNOWN_CHAIN"
 * error.reason.chainId // => 10
 * ```
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class ConfigError extends internal.family("ConfigError")<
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
    return internal.docsPath("ConfigError")
  }

  get docsUrl(): string {
    return internal.docsUrl("ConfigError")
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
 * Checks whether a value is a `ConfigError`, from any copy of the package.
 *
 * @stability stable
 * @category guards
 * @since 0.1.0
 */
export const isConfigError = (u: unknown): u is ConfigError => Predicate.hasProperty(u, TypeId)
