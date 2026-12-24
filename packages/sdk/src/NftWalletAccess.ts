/**
 * Other addresses that may use the NFT's wallet, such as the key of an agent that runs on a server. Kept out of the barrel,
 * because it gives away everything in the wallet: import `@awakened-fun/sdk/NftWalletAccess`.
 *
 * **Details**
 *
 * - There is one kind of access, and it is full: every token and NFT in the wallet, and signatures in its name. The wallet
 *   has no limits to set. To let an agent spend an amount, send that amount to an address of its own.
 * - Access belongs to the holder who gave it, so it ends when the NFT is sold. **It comes back when the same holder gets
 *   the NFT again.**
 * - It is a feature of Tokenbound's ERC-6551 account. No standard defines it.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { Address } from "viem"

import type * as Awakened from "./Awakened.ts"
import * as internal from "./internal/nftWallet/access.ts"
import { run } from "./internal/run.ts"
import type * as NftWallet from "./NftWallet.ts"
import type * as Write from "./Write.ts"

/**
 * Who may use the wallet.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Allowed {
  readonly addresses: ReadonlyArray<Address>
  /** `false` when the RPC does not serve the whole history: who is listed has access, and there can be more. */
  readonly isComplete: boolean
}

/**
 * Types of `NftWalletAccess.allow`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace allow {
  /**
   * Options for `NftWalletAccess.allow`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends NftWallet.Selection {
    readonly address: Address
    /** Says that you know what `address` gets: everything in the wallet, and signatures in its name. */
    readonly accept: "full-control"
  }
}

/**
 * Lets an address do **everything** with the NFT's wallet: send all it has, and sign for it.
 *
 * **When to use**
 *
 * Use when an agent acts alone and its wallet has little in it. Whoever gets the agent's key can empty the wallet.
 *
 * **Details**
 *
 * - It calls `setPermissions` on Tokenbound's ERC-6551 account. A wallet nobody created yet is created first.
 * - The address then uses `NftWallet.send`, `NftWallet.via`, `NftWallet.sponsoredVia` and `NftWallet.signMessage` as the
 *   holder does. It cannot lock the wallet, or let others use it.
 * - Only the holder can do it, in a transaction of their own. It fails with `AgentError` (`NotHolder`) for others, and with
 *   `NftWalletError` (`NftWalletLocked`) while the wallet is locked.
 *
 * **Example** (Letting an agent use its wallet)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import * as NftWalletAccess from "@awakened-fun/sdk/NftWalletAccess"
 *
 * await Write.send(awakened, NftWalletAccess.allow({ nft, address: agentKey, accept: "full-control" }))
 * ```
 *
 * @see remove
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const allow: (options: allow.Options) => Write.Write<void, NftWallet.send.ErrorType> = internal.allow

/**
 * Types of `NftWalletAccess.remove`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace remove {
  /**
   * Options for `NftWalletAccess.remove`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends NftWallet.Selection {
    readonly address: Address
  }
}

/**
 * Takes the access of an address back.
 *
 * **Details**
 *
 * It calls `setPermissions` on Tokenbound's ERC-6551 account. The rules are those of `NftWalletAccess.allow`.
 *
 * **Gotchas**
 *
 * - It fails while the wallet is locked, and an address with access can still sign for a locked wallet. Take the access back
 *   before you lock it.
 * - What the address did stays, such as an allowance it gave. `NftWallet.getExposure` lists those.
 *
 * **Example** (Stopping an agent)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import * as NftWalletAccess from "@awakened-fun/sdk/NftWalletAccess"
 *
 * await Write.send(awakened, NftWalletAccess.remove({ nft, address: agentKey }))
 * ```
 *
 * @see allow
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const remove: (options: remove.Options) => Write.Write<void, NftWallet.send.ErrorType> = internal.remove

/**
 * Types of `NftWalletAccess.isAllowed`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace isAllowed {
  /**
   * What `NftWalletAccess.isAllowed` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters extends NftWallet.Selection {
    readonly address: Address
  }

  /**
   * Options for `NftWalletAccess.isAllowed`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }
}

/**
 * Checks whether the present holder gave an address access to the NFT's wallet. It is `false` for the holder, who needs
 * none.
 *
 * **Details**
 *
 * It reads `permissions` on Tokenbound's ERC-6551 account.
 *
 * **Example** (Checking an agent's key)
 *
 * ```ts
 * import * as NftWalletAccess from "@awakened-fun/sdk/NftWalletAccess"
 *
 * const canAct = await NftWalletAccess.isAllowed(awakened, { nft, address: agentKey })
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const isAllowed = (awakened: Awakened.Awakened, options: isAllowed.Options): Promise<boolean> =>
  run(internal.isAllowed(awakened, options), options)

/**
 * Types of `NftWalletAccess.getAll`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getAll {
  /**
   * What `NftWalletAccess.getAll` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters extends NftWallet.Selection {
    /**
     * The block to start from, when you know that the wallet is not older. It saves requests.
     *
     * @default 0
     */
    readonly fromBlock?: bigint | undefined
  }

  /**
   * Options for `NftWalletAccess.getAll`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }
}

/**
 * Lists the addresses that have access to the NFT's wallet now.
 *
 * **Details**
 *
 * The wallet has no list. It reads the `PermissionUpdated` events, newest first, as `NftWallet.getExposure` reads its own,
 * and then asks `permissions` for each address. `isComplete` is `false` when the RPC does not serve the whole history.
 * It stops after about 30 seconds, which a slow public RPC can take.
 *
 * **Example** (Showing who can use the wallet)
 *
 * ```ts
 * import * as NftWalletAccess from "@awakened-fun/sdk/NftWalletAccess"
 *
 * const { addresses, isComplete } = await NftWalletAccess.getAll(awakened, { nft })
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getAll = (awakened: Awakened.Awakened, options: getAll.Options): Promise<Allowed> =>
  run(internal.getAll(awakened, options), options)
