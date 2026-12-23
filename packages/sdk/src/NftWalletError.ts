/**
 * Failures of an NFT's own wallet: it is locked, it lacks a feature, a bundler refuses it, or a transfer would lose an NFT
 * for good.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Data from "effect/Data"
import * as Predicate from "effect/Predicate"
import type { Address } from "viem"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/errors/awakenedError.ts"
import type * as Nft from "./Nft.ts"

const TypeId = "~@awakened-fun/sdk/NftWalletError" as const

/**
 * The wallet is locked, so it can send nothing until the lock ends. Nothing was sent.
 *
 * **Details**
 *
 * Code `NFT_WALLET_LOCKED`. Retrying works once `until` has passed. Nobody can end a lock early.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class NftWalletLocked extends Data.TaggedError("NftWalletLocked")<
  AwakenedError.ReasonFields & { readonly address: Address; readonly until: Date }
> {
  readonly code = "NFT_WALLET_LOCKED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Wait until the lock ends. Nobody can end it early."
  override get message(): string {
    return internal.withDetail(`The wallet ${this.address} is locked until ${this.until.toISOString()}`, this.detail)
  }
}

/**
 * The transfer would put an NFT into its own wallet, or into a wallet that belongs to it through others. Nobody could
 * ever move it again. Nothing was sent.
 *
 * **Details**
 *
 * Code `OWNERSHIP_CYCLE`. Retrying fails the same way. `nft` is the NFT that would be stuck, and `to` where it was going.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class OwnershipCycle extends Data.TaggedError("OwnershipCycle")<
  AwakenedError.ReasonFields & { readonly nft: Nft.Nft; readonly to: Address }
> {
  readonly code = "OWNERSHIP_CYCLE"
  readonly isRetryable: boolean = false
  readonly hint: string = "Send the NFT to an account that does not belong to it."
  override get message(): string {
    return internal.withDetail(
      `${this.to} belongs to ${this.nft.address} #${this.nft.tokenId}, which would be stuck there for ever`,
      this.detail
    )
  }
}

/**
 * The NFT's wallet does not exist yet, and this needs it to answer for its signature.
 *
 * **Details**
 *
 * Code `NFT_WALLET_NOT_CREATED`. Retrying works once somebody created it.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class NftWalletNotCreated extends Data.TaggedError("NftWalletNotCreated")<
  AwakenedError.ReasonFields & { readonly address: Address }
> {
  readonly code = "NFT_WALLET_NOT_CREATED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Send `NftWallet.create` first."
  override get message(): string {
    return internal.withDetail(`The NFT's wallet ${this.address} does not exist yet`, this.detail)
  }
}

/**
 * The NFT's wallet runs a contract without this feature: one of your own, passed as `implementation`. Nothing was sent.
 *
 * **Details**
 *
 * Code `NOT_SUPPORTED_BY_WALLET`. Retrying fails the same way. `feature` is the SDK's function.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class NotSupportedByWallet extends Data.TaggedError("NotSupportedByWallet")<
  AwakenedError.ReasonFields & { readonly feature: string; readonly implementation: Address }
> {
  readonly code = "NOT_SUPPORTED_BY_WALLET"
  readonly isRetryable: boolean = false
  readonly hint: string = "Leave out `implementation` to use Tokenbound's wallet, which supports it."
  override get message(): string {
    return internal.withDetail(
      `The wallet contract ${this.implementation} does not support ${this.feature}`,
      this.detail
    )
  }
}

/**
 * The bundler, or its paymaster, refused to send for the NFT's wallet. Nothing was sent.
 *
 * **Details**
 *
 * Code `BUNDLER_REFUSED`. `cause` is their answer: often the paymaster does not pay for this wallet, or the wallet has to
 * pay and has too little ETH.
 *
 * Some bundlers refuse the wallet of every NFT. Tokenbound's wallet works with version 0.6 of the EntryPoint only. It also
 * reads who holds the NFT while it is checked, which the shared rules of bundlers (ERC-7562) forbid.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class BundlerRefused extends Data.TaggedError("BundlerRefused")<AwakenedError.ReasonFields> {
  readonly code = "BUNDLER_REFUSED"
  readonly isRetryable: boolean = false
  readonly hint: string =
    "Read `cause`. If the bundler takes no EntryPoint 0.6 or follows ERC-7562, use another one, or send with `relay`."
  override get message(): string {
    return internal.withDetail("The bundler or its paymaster refused to send for the NFT's wallet", this.detail)
  }
}

/**
 * Every reason an `NftWalletError` has.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Reason = BundlerRefused | NftWalletLocked | NftWalletNotCreated | NotSupportedByWallet | OwnershipCycle

/**
 * The NFT's wallet cannot do this. `isRetryable` says whether the same call can succeed later.
 *
 * **Details**
 *
 * `reason` says which failure it is. Narrow on `reason._tag` (or `code`), or use `Effect.catchReason` in the
 * Effect API. The context fields say where it happened, when known.
 *
 * **Example** (Reading a wallet failure)
 *
 * ```ts import.meta.vitest
 * import { NftWalletError } from "@awakened-fun/sdk"
 *
 * const error = new NftWalletError.NftWalletError({
 *   reason: new NftWalletError.NftWalletLocked({
 *     address: "0x0000000000000000000000000000000000000001",
 *     until: new Date("2027-01-01")
 *   })
 * })
 *
 * error.code // => "NFT_WALLET_LOCKED"
 * ```
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class NftWalletError extends Data.TaggedError("NftWalletError")<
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
    return internal.docsPath("NftWalletError")
  }

  get docsUrl(): string {
    return internal.docsUrl("NftWalletError")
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
 * Checks whether a value is an `NftWalletError`, from any copy of the package.
 *
 * @stability unstable
 * @category guards
 * @since 0.1.0
 */
export const isNftWalletError = (u: unknown): u is NftWalletError => Predicate.hasProperty(u, TypeId)
