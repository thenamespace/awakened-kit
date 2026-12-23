/**
 * Another account that manages the agent for the holder, such as a server's. The holder keeps the NFT, and the delegate
 * can never move it.
 *
 * **Details**
 *
 * - The permission is a delegation on delegate.xyz for this one NFT and this one right.
 * - It ends when the NFT changes hands, because it is the old holder's. It counts again if the NFT comes back.
 * - It works for ERC-721 tokens only. For others it fails with `AgentError` (`NoSingleOwner`).
 *
 * **Gotchas**
 *
 * A delegate can change the agent's file and payment address. Allow only an account you trust with both.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { Address } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as InputError from "./InputError.ts"
import * as internal from "./internal/delegate/delegate.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"
import type * as Write from "./Write.ts"

/**
 * A delegate of an NFT's agent.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Selection {
  readonly nft: Nft.Nft
  /** The delegate's account. */
  readonly address: Address
}

/**
 * What the functions of `Delegate` fail with. Sending a write adds `Write.Write.SendError`.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export type ErrorType =
  | AgentError.AgentError
  | ChainError.ChainError
  | ConfigError.ConfigError
  | InputError.InputError

/**
 * Lets an account manage the agent.
 *
 * **Details**
 *
 * It calls `delegateERC721` on the delegate.xyz registry, with the rights the adapter asks for.
 *
 * Only the holder can send it: anybody else fails with `AgentError` (`NotHolder`), delegates too. The NFT needs no agent
 * yet, and the delegate can then register it.
 *
 * **Example** (Allowing a server)
 *
 * ```ts
 * import { Delegate, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Delegate.allow({ nft, address: server }))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const allow: (options: Selection) => Write.Write<void, ErrorType> = internal.allow

/**
 * Takes the permission of `Delegate.allow` back.
 *
 * **Details**
 *
 * It calls `delegateERC721` on the delegate.xyz registry, with `enable` off.
 *
 * **Gotchas**
 *
 * An account the holder gave its whole wallet on delegate.xyz stays a delegate: `Delegate.isAllowed` says so, and only
 * delegate.xyz's own app ends that.
 *
 * **Example** (Removing a delegate)
 *
 * ```ts
 * import { Delegate, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Delegate.remove({ nft, address: server }))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const remove: (options: Selection) => Write.Write<void, ErrorType> = internal.remove

/**
 * Types of `Delegate.isAllowed`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace isAllowed {
  /**
   * Options for `Delegate.isAllowed`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Selection {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }
}

/**
 * Whether an account is a delegate of the NFT's current holder. It is `false` for the holder, who needs no permission.
 *
 * **Details**
 *
 * It reads `checkDelegateForERC721` on the delegate.xyz registry.
 *
 * **Example** (Checking a server's own account)
 *
 * ```ts
 * import { Delegate } from "@awakened-fun/sdk"
 *
 * const canManage = await Delegate.isAllowed(awakened, { nft, address: server })
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const isAllowed = (awakened: Awakened.Awakened, options: isAllowed.Options): Promise<boolean> =>
  run(internal.isAllowed(awakened, options), options)
