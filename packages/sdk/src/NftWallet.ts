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
import * as balances from "./internal/nftWallet/balances.ts"
import * as creating from "./internal/nftWallet/create.ts"
import * as sending from "./internal/nftWallet/send.ts"
import * as route from "./internal/nftWallet/via.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"
import type * as NftWalletError from "./NftWalletError.ts"
import type * as PlanError from "./PlanError.ts"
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
 * What reading or creating a wallet fails with. Sending a write adds `Write.Write.SendError`.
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

/**
 * What an NFT's wallet has.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Balances {
  /** The wallet's address. */
  readonly address: Address
  /** Wei of the chain's own currency, such as ETH. */
  readonly native: bigint
  /** One for each token asked for, in the same order, in the token's smallest unit. */
  readonly tokens: ReadonlyArray<{ readonly token: Address; readonly amount: bigint }>
}

/**
 * Types of `NftWallet.getBalances`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getBalances {
  /**
   * What `NftWallet.getBalances` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters extends Selection {
    /** ERC-20 tokens to read too. The chain has no list of what an account holds. */
    readonly tokens?: ReadonlyArray<Address> | undefined
  }

  /**
   * Options for `NftWallet.getBalances`.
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
 * Reads what the NFT's wallet has, whether it was created or not.
 *
 * **Details**
 *
 * It reads the account's balance, and `balanceOf` on each ERC-20 token.
 *
 * **Example** (Reading the wallet's money)
 *
 * ```ts
 * import { NftWallet } from "@awakened/sdk"
 *
 * const { native, tokens } = await NftWallet.getBalances(awakened, { nft, tokens: [usdc] })
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getBalances = (awakened: Awakened.Awakened, options: getBalances.Options): Promise<Balances> =>
  run(balances.getBalances(awakened, options), options)

/**
 * Types of `NftWallet.send`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace send {
  /**
   * One thing the wallet sends: money, a contract call, or both.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Call {
    readonly to: Address
    /** Wei, from the NFT's wallet. */
    readonly value?: bigint | undefined
    readonly data?: Hex | undefined
  }

  /**
   * Options for `NftWallet.send`: one call, or several that succeed or fail together.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Options =
    & Selection
    & (
      | (Call & { readonly calls?: undefined })
      | {
        readonly calls: ReadonlyArray<Call>
        readonly to?: undefined
        readonly value?: undefined
        readonly data?: undefined
      }
    )

  /**
   * What the writes that send from the wallet fail with. Sending them adds `Write.Write.SendError`.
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
    | NftWalletError.NftWalletError
}

/**
 * Sends money or calls contracts from the NFT's wallet.
 *
 * **Details**
 *
 * - It calls `execute` on the ERC-6551 account, or `executeBatch` for several calls. Several calls are one transaction
 *   with any wallet, and succeed or fail together.
 * - The holder sends it and pays the gas. The value comes from the NFT's wallet.
 * - A wallet nobody created yet is created first, with a call in front.
 * - It fails with `AgentError` (`NotHolder`) for another sender, delegates too. It fails with `NftWalletError`
 *   (`NftWalletLocked`) while the wallet is locked.
 * - It fails with `NftWalletError` (`OwnershipCycle`) for a transfer of an NFT into its own wallet, also when the transfer
 *   is in `data`: nobody could move that NFT again.
 *
 * **Gotchas**
 *
 * An address says whose wallet it is only once the wallet exists. A transfer into the wallet of an NFT that the moved NFT
 * holds itself is not recognised before that wallet is created.
 *
 * **Example** (Sending money, and calling a contract)
 *
 * ```ts
 * import { NftWallet, Write } from "@awakened/sdk"
 *
 * await Write.send(awakened, NftWallet.send({ nft, to: friend, value: 10_000_000_000_000_000n }))
 * await Write.send(awakened, NftWallet.send({ nft, calls: [{ to: token, data: approve }, { to: vault, data: deposit }] }))
 * ```
 *
 * @see via
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const send: (options: send.Options) => Write.Write<void, send.ErrorType> = sending.send

/**
 * Types of `NftWallet.transferToken`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace transferToken {
  /**
   * Options for `NftWallet.transferToken`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Selection {
    /** The ERC-20 token. */
    readonly token: Address
    readonly to: Address
    /** In the token's smallest unit: `1_000_000n` is 1 USDC. */
    readonly amount: bigint
  }
}

/**
 * Sends an ERC-20 token from the NFT's wallet.
 *
 * **Details**
 *
 * It calls `transfer` on the token through `execute` on the ERC-6551 account, with the rules of `NftWallet.send`.
 *
 * **Example** (Sending 5 USDC)
 *
 * ```ts
 * import { NftWallet, Write } from "@awakened/sdk"
 *
 * await Write.send(awakened, NftWallet.transferToken({ nft, token: usdc, to: friend, amount: 5_000_000n }))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const transferToken: (options: transferToken.Options) => Write.Write<void, send.ErrorType> =
  sending.transferToken

/**
 * Types of `NftWallet.transferNft`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace transferNft {
  /**
   * Options for `NftWallet.transferNft`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Selection {
    /** The NFT that moves, on the chain of `nft`: one the wallet of `nft` holds. */
    readonly item: { readonly address: Address; readonly tokenId: bigint }
    readonly to: Address
    /**
     * How many, for an ERC-1155 or ERC-6909 token.
     *
     * @default 1
     */
    readonly amount?: bigint | undefined
  }
}

/**
 * Sends an NFT that the NFT's wallet holds.
 *
 * **Details**
 *
 * It calls `safeTransferFrom` for ERC-721 and ERC-1155, and `transfer` for ERC-6909 and for contracts older than
 * ERC-165, such as CryptoKitties, with the rules of `NftWallet.send`.
 *
 * **Example** (Giving away an NFT from the wallet)
 *
 * ```ts
 * import { NftWallet, Write } from "@awakened/sdk"
 *
 * await Write.send(awakened, NftWallet.transferNft({ nft, item: { address: hats, tokenId: 7n }, to: friend }))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const transferNft: (options: transferNft.Options) => Write.Write<void, send.ErrorType> = sending.transferNft

/**
 * Types of `NftWallet.via`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace via {
  /**
   * What `NftWallet.via` adds to the errors of a write.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = send.ErrorType | PlanError.PlanError
}

/**
 * Makes any write come from the NFT's wallet: pass it as `via`. To other contracts, the NFT's wallet is then the sender.
 *
 * **When to use**
 *
 * Use when the agent itself should own, sign up for or pay for something. `NftWallet.send` is enough for calls you have.
 *
 * **Details**
 *
 * - It puts the write's calls into `execute` or `executeBatch` on the ERC-6551 account. Several writes in one send become
 *   one transaction with any wallet, except steps that wait.
 * - The holder sends it and pays the gas, and the rules of `NftWallet.send` apply: who may use it, a wallet that is
 *   created first, a locked wallet, and an NFT into its own wallet.
 * - It fails with `PlanError` (`PlanChainMismatch`) for a write on another chain than the NFT's.
 *
 * **Example** (Awakening an NFT that is in the wallet of another)
 *
 * ```ts
 * import { Identity, NftWallet, Write } from "@awakened/sdk"
 *
 * await Write.send(awakened, Identity.register({ nft: hat, fileUrl }), { via: NftWallet.via({ nft }) })
 * ```
 *
 * @see send
 * @stability unstable
 * @category routes
 * @since 0.1.0
 */
export const via: (options: Selection) => Write.Write.Via<via.ErrorType> = route.via
