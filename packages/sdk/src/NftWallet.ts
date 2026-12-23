/**
 * The wallet an NFT owns (ERC-6551): an account at a fixed address that only the NFT's holder can use. Others call it a
 * token bound account.
 *
 * **Details**
 *
 * - The address is known before the wallet exists, and it can receive money and tokens by then.
 * - The wallet moves with the NFT. When the NFT is sold, the buyer controls everything in it.
 * - Tokens with many holders (ERC-1155 and ERC-6909) have no wallet.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { Address, Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as InputError from "./InputError.ts"
import * as reads from "./internal/nftWallet/address.ts"
import * as creating from "./internal/nftWallet/create.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"
import type * as Write from "./Write.ts"

/**
 * Which wallet of which NFT. An NFT has one wallet per implementation and salt, and apps use the default.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Selection {
  readonly nft: Nft.Nft
  /**
   * The contract the wallet runs.
   *
   * @default Tokenbound's AccountV3 on the NFT's chain
   */
  readonly implementation?: Address | undefined
  /**
   * Tells several wallets of the same NFT apart.
   *
   * @default 0
   */
  readonly salt?: Hex | undefined
}

/**
 * What the functions of `NftWallet` fail with. Sending a write adds `Write.Write.SendError`.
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
 * What `NftWallet.create` returns.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Created {
  readonly address: Address
}

/**
 * Types of `NftWallet.getAddress`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getAddress {
  /**
   * Options for `NftWallet.getAddress`.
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
 * Reads the address of the NFT's wallet, whether it was created or not. It rejects with `AgentError` (`NoSingleOwner`)
 * for a token many people can hold.
 *
 * **Details**
 *
 * It reads `account` on the ERC-6551 registry.
 *
 * **Example** (Reading the wallet's address)
 *
 * ```ts
 * import { NftWallet } from "@awakened/sdk"
 *
 * const address = await NftWallet.getAddress(awakened, { nft })
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getAddress = (awakened: Awakened.Awakened, options: getAddress.Options): Promise<Address> =>
  run(reads.getAddress(awakened, options), options)

/**
 * Types of `NftWallet.isCreated`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace isCreated {
  /**
   * Options for `NftWallet.isCreated`.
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
 * Checks whether the NFT's wallet exists. Until it does, it can receive but not send.
 *
 * **Details**
 *
 * It reads `token` on the ERC-6551 account.
 *
 * **Example** (Checking the wallet)
 *
 * ```ts
 * import { NftWallet } from "@awakened/sdk"
 *
 * const isReady = await NftWallet.isCreated(awakened, { nft })
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const isCreated = (awakened: Awakened.Awakened, options: isCreated.Options): Promise<boolean> =>
  run(reads.isCreated(awakened, options), options)

/**
 * Creates the NFT's wallet.
 *
 * **Details**
 *
 * - It calls `createAccount` on the ERC-6551 registry.
 * - Anybody can create it, and only the NFT's holder can use it.
 * - Creating a wallet that exists changes nothing.
 *
 * **Example** (Awakening an NFT in one approval)
 *
 * ```ts
 * import { Identity, NftWallet, Write } from "@awakened/sdk"
 *
 * const { value: [identity, wallet] } = await Write.send(awakened, [
 *   Identity.register({ nft, fileUrl: "https://example.com/momo.json" }),
 *   NftWallet.create({ nft })
 * ])
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const create: (options: Selection) => Write.Write<Created, ErrorType> = creating.create
