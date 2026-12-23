/**
 * Another account that manages the agent for the holder, such as a server's. The holder keeps the NFT, and the helper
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
 * A helper can change the agent's file and payment address. Allow only an account you trust with both.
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
import * as internal from "./internal/helper/helper.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"
import type * as Write from "./Write.ts"

/**
 * A helper of an NFT's agent.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Selection {
  readonly nft: Nft.Nft
  /** The helper's account. */
  readonly address: Address
}

/**
 * What the functions of `Helper` fail with. Sending a write adds `Write.Write.SendError`.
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
 * Only the holder can send it: anybody else fails with `AgentError` (`NotHolder`), helpers too. The NFT needs no agent
 * yet, and the helper can then register it.
 *
 * **Example** (Allowing a server)
 *
 * ```ts
 * import { Helper, Write } from "@awakened/sdk"
 *
 * await Write.send(awakened, Helper.allow({ nft, address: server }))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const allow: (options: Selection) => Write.Write<void, ErrorType> = internal.allow

/**
 * Takes the permission of `Helper.allow` back.
 *
 * **Gotchas**
 *
 * An account the holder gave its whole wallet on delegate.xyz stays a helper: `Helper.isAllowed` says so, and only
 * delegate.xyz's own app ends that.
 *
 * **Example** (Removing a helper)
 *
 * ```ts
 * import { Helper, Write } from "@awakened/sdk"
 *
 * await Write.send(awakened, Helper.remove({ nft, address: server }))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const remove: (options: Selection) => Write.Write<void, ErrorType> = internal.remove

/**
 * Types of `Helper.isAllowed`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace isAllowed {
  /**
   * Options for `Helper.isAllowed`.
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
 * Whether an account is a helper of the NFT's current holder. It is `false` for the holder, who needs no permission.
 *
 * **Example** (Checking a server's own account)
 *
 * ```ts
 * import { Helper } from "@awakened/sdk"
 *
 * const canManage = await Helper.isAllowed(awakened, { nft, address: server })
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const isAllowed = (awakened: Awakened.Awakened, options: isAllowed.Options): Promise<boolean> =>
  run(internal.isAllowed(awakened, options), options)
