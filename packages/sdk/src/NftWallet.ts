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
 * @stability stable
 * @since 0.1.0
 */
import type { Account, Address, Hex, SignableMessage, TypedData, TypedDataDefinition } from "viem"
import type { BundlerClient } from "viem/account-abstraction"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as InputError from "./InputError.ts"
import * as reads from "./internal/nftWallet/address.ts"
import * as balances from "./internal/nftWallet/balances.ts"
import * as creating from "./internal/nftWallet/create.ts"
import * as exposure from "./internal/nftWallet/exposure.ts"
import * as locking from "./internal/nftWallet/lock.ts"
import * as sending from "./internal/nftWallet/send.ts"
import * as signing from "./internal/nftWallet/signature.ts"
import * as sponsoring from "./internal/nftWallet/sponsoredVia.ts"
import * as route from "./internal/nftWallet/via.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"
import type * as NftWalletError from "./NftWalletError.ts"
import type * as PlanError from "./PlanError.ts"
import type * as WalletError from "./WalletError.ts"
import type * as Write from "./Write.ts"

/**
 * Which wallet of which NFT. An NFT has one wallet per implementation and salt, and apps use the default.
 *
 * @stability stable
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
 * @stability stable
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
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Created {
  readonly address: Address
}

/**
 * Types of `NftWallet.getAddress`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace getAddress {
  /**
   * Options for `NftWallet.getAddress`.
   *
   * @stability stable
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
 * It computes what `account` on the ERC-6551 registry answers, and reads the chain only for the kind of the token.
 *
 * **Example** (Reading the wallet's address)
 *
 * ```ts
 * import { NftWallet } from "@awakened-fun/sdk"
 *
 * const address = await NftWallet.getAddress(awakened, { nft })
 * ```
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const getAddress = (awakened: Awakened.Awakened, options: getAddress.Options): Promise<Address> =>
  run(reads.getAddress(awakened, options), options)

/**
 * Types of `NftWallet.isCreated`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace isCreated {
  /**
   * Options for `NftWallet.isCreated`.
   *
   * @stability stable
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
 * import { NftWallet } from "@awakened-fun/sdk"
 *
 * const isReady = await NftWallet.isCreated(awakened, { nft })
 * ```
 *
 * @stability stable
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
 * - `Payments.set` creates the wallet when it pays into it, so awakening an NFT does not need this.
 * - Creating a wallet that exists changes nothing. It still sends a transaction, so ask `NftWallet.isCreated` first.
 *
 * **Example** (Creating the wallet)
 *
 * ```ts
 * import { NftWallet, Write } from "@awakened-fun/sdk"
 *
 * const { value: { address } } = await Write.send(awakened, NftWallet.create({ nft }))
 * ```
 *
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const create: (options: Selection) => Write.Write<Created, ErrorType> = creating.create

/**
 * What an NFT's wallet has.
 *
 * @stability stable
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
 * @stability stable
 * @since 0.1.0
 */
export declare namespace getBalances {
  /**
   * What `NftWallet.getBalances` reads.
   *
   * @stability stable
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
   * @stability stable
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
 * import { NftWallet } from "@awakened-fun/sdk"
 *
 * const { native, tokens } = await NftWallet.getBalances(awakened, { nft, tokens: [usdc] })
 * ```
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const getBalances = (awakened: Awakened.Awakened, options: getBalances.Options): Promise<Balances> =>
  run(balances.getBalances(awakened, options), options)

/**
 * Types of `NftWallet.send`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace send {
  /**
   * One thing the wallet sends: money, a contract call, or both.
   *
   * @stability stable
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
   * @stability stable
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
   * @stability stable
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
 * holds itself is not recognised before that wallet is created, and neither is one into the NFT's own wallet with another
 * `salt` or `implementation`.
 *
 * **Example** (Sending money, and calling a contract)
 *
 * ```ts
 * import { NftWallet, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, NftWallet.send({ nft, to: friend, value: 10_000_000_000_000_000n }))
 * await Write.send(awakened, NftWallet.send({ nft, calls: [{ to: token, data: approve }, { to: vault, data: deposit }] }))
 * ```
 *
 * @see via
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const send: (options: send.Options) => Write.Write<void, send.ErrorType> = sending.send

/**
 * Types of `NftWallet.transferToken`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace transferToken {
  /**
   * Options for `NftWallet.transferToken`.
   *
   * @stability stable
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
 * import { NftWallet, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, NftWallet.transferToken({ nft, token: usdc, to: friend, amount: 5_000_000n }))
 * ```
 *
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const transferToken: (options: transferToken.Options) => Write.Write<void, send.ErrorType> =
  sending.transferToken

/**
 * Types of `NftWallet.transferNft`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace transferNft {
  /**
   * Options for `NftWallet.transferNft`.
   *
   * @stability stable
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
 * import { NftWallet, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, NftWallet.transferNft({ nft, item: { address: hats, tokenId: 7n }, to: friend }))
 * ```
 *
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const transferNft: (options: transferNft.Options) => Write.Write<void, send.ErrorType> = sending.transferNft

/**
 * Types of `NftWallet.via`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace via {
  /**
   * What `NftWallet.via` adds to the errors of a write.
   *
   * @stability stable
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
 * - `NftWallet.send` and the transfers of the same wallet go through it too, as one execution.
 * - It fails with `PlanError` (`PlanChainMismatch`) for a write on another chain than the NFT's.
 *
 * **Example** (Awakening an NFT that is in the wallet of another)
 *
 * ```ts
 * import { Identity, NftWallet, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Identity.register({ nft: hat, fileUrl }), { via: NftWallet.via({ nft }) })
 * ```
 *
 * @see send
 * @see sponsoredVia
 * @stability stable
 * @category routes
 * @since 0.1.0
 */
export const via: (options: Selection) => Write.Write.Via<via.ErrorType> = route.via

/**
 * Types of `NftWallet.sponsoredVia`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace sponsoredVia {
  /**
   * What the holder signed: an ERC-4337 operation for version 0.6 of the EntryPoint, as `handleOps` takes it.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Operation {
    /** The NFT's wallet. */
    readonly sender: Address
    readonly nonce: bigint
    /** Creates the wallet, or `0x` when it exists. */
    readonly initCode: Hex
    /** What the wallet does: a call of `execute` or `executeBatch`. */
    readonly callData: Hex
    readonly callGasLimit: bigint
    readonly verificationGasLimit: bigint
    readonly preVerificationGas: bigint
    readonly maxFeePerGas: bigint
    readonly maxPriorityFeePerGas: bigint
    readonly paymasterAndData: Hex
    readonly signature: Hex
  }

  /**
   * Options for `NftWallet.sponsoredVia`: which wallet, and who sends for it. Only Tokenbound's own wallet can be sponsored.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Options =
    & Pick<Selection, "nft" | "salt">
    & { readonly implementation?: undefined }
    & (
      | {
        /** viem's `createBundlerClient`, with the `paymaster` that pays. Without one, the NFT's wallet pays. */
        readonly bundler: BundlerClient
        /**
         * The most the NFT's wallet may pay for gas when no paymaster does, in wei. The bundler says what gas costs, and the
         * holder cannot see it.
         *
         * @default 20_000_000_000_000_000n (0.02 ETH)
         */
        readonly maxGasCost?: bigint | undefined
        readonly relay?: undefined
      }
      | {
        /** Sends the operation in a transaction that somebody else pays, and returns its hash. */
        readonly relay: (operation: Operation) => Promise<Hex>
        readonly bundler?: undefined
        readonly maxGasCost?: undefined
      }
    )

  /**
   * What `NftWallet.sponsoredVia` adds to the errors of a write.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = via.ErrorType | WalletError.WalletError
}

/**
 * Makes any write come from the NFT's wallet while somebody else pays the gas: pass it as `via`. The holder signs, and
 * needs no ETH.
 *
 * **When to use**
 *
 * Use when your app pays for its users. With `relay` your own server sends the transaction. With `bundler` an ERC-4337
 * service does.
 *
 * **Details**
 *
 * - The write becomes an ERC-4337 operation of the NFT's wallet, for `handleOps` on version 0.6 of the EntryPoint. The
 *   holder signs its hash with `personal_sign`. An operation creates the wallet when nobody did yet.
 * - The rules are those of `NftWallet.via`, and they are checked before the holder signs.
 * - `relay` gets the signed operation with its fees at 0. Send it to `handleOps`, from any account. A rejection becomes
 *   `PlanError` (`RouteFailed`), with yours as its cause.
 * - It fails with `NftWalletError` (`BundlerRefused`) when the bundler or its paymaster says no, or when the wallet would
 *   pay more than `maxGasCost`, and with `ChainError` (`ReceiptTimeout`) when the operation has not landed after two minutes,
 *   or `timeout`. `Write.resume` waits again, also when your server sent the operation and its answer got lost.
 * - The chain says whether the operation ran. The bundler and your server are not trusted with that.
 *
 * **Gotchas**
 *
 * - A bundler that follows ERC-7562 to the letter refuses the wallet of every NFT, and some take no EntryPoint 0.6: see
 *   `NftWalletError.BundlerRefused`. Try yours first, or use `relay`.
 * - Your server decides what it pays for. Check `sender`, `initCode` and `callData`, and who asks, before you send an
 *   operation.
 * - An operation stays valid until the wallet uses its nonce. One that your server refused can still be sent by whoever has
 *   it, and it does what the holder signed.
 * - The holder sees a hash, not what it does. Say so in your app.
 * - A bundler's estimate leaves out the gas of a Safe's signatures. When a Safe holds the NFT, use `relay`.
 *
 * **Example** (Paying from your own server)
 *
 * ```ts
 * import { Identity, NftWallet, Write } from "@awakened-fun/sdk"
 * import { stringify } from "viem"
 *
 * const via = NftWallet.sponsoredVia({
 *   nft,
 *   relay: async (operation) => {
 *     const response = await fetch("/api/sponsor", { method: "POST", body: stringify(operation) })
 *     const { hash } = await response.json()
 *
 *     return hash
 *   }
 * })
 * await Write.send(awakened, Identity.register({ nft: hat, fileUrl }), { via })
 * ```
 *
 * **Example** (Paying through a bundler)
 *
 * ```ts
 * import { NftWallet, Write } from "@awakened-fun/sdk"
 * import { http } from "viem"
 * import { createBundlerClient } from "viem/account-abstraction"
 *
 * const bundler = createBundlerClient({ transport: http(bundlerUrl), paymaster: true })
 * await Write.send(awakened, write, { via: NftWallet.sponsoredVia({ nft, bundler }) })
 * ```
 *
 * @see via
 * @stability unstable
 * @category routes
 * @since 0.1.0
 */
export const sponsoredVia: (options: sponsoredVia.Options) => Write.Write.Via<sponsoredVia.ErrorType> =
  sponsoring.sponsoredVia

/**
 * Types of `NftWallet.signMessage`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace signMessage {
  /**
   * What `NftWallet.signMessage` signs.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters extends Selection {
    /** Text, or the bytes of `raw`. */
    readonly message: SignableMessage
    /**
     * Who signs for the wallet.
     *
     * @default the client's account
     */
    readonly account?: Account | Address | undefined
  }

  /**
   * Options for `NftWallet.signMessage`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the call: it rejects with `signal.reason`. A prompt that is open stays open. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What signing for the NFT's wallet fails with.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | InputError.InputError
    | WalletError.WalletError
}

/**
 * Signs a message as the NFT's wallet, for instance to log in to an app as the agent. The holder signs for free.
 *
 * **Details**
 *
 * - The holder's wallet makes the signature with `personal_sign`, and the ERC-6551 account accepts it in
 *   `isValidSignature` (ERC-1271), because the holder controls it. A Safe can be the holder too.
 * - Before the wallet exists, the signature carries the call that creates it (ERC-6492).
 * - It fails with `AgentError` (`NotHolder`) for an account the wallet does not obey, before it asks for a signature.
 *
 * **Gotchas**
 *
 * - The holder sees the message, and nothing that says it is for the NFT's wallet. Say so in your app.
 * - A signature is worth nothing once the NFT is sold, because the wallet then obeys the buyer.
 *
 * **Example** (Logging in as the agent)
 *
 * ```ts
 * import { NftWallet } from "@awakened-fun/sdk"
 *
 * const signature = await NftWallet.signMessage(awakened, { nft, message: "Log in to example.com" })
 * ```
 *
 * @see isValidSignature
 * @stability stable
 * @category signing
 * @since 0.1.0
 */
export const signMessage = (awakened: Awakened.Awakened, options: signMessage.Options): Promise<Hex> =>
  run(signing.signMessage(awakened, options), options)

/**
 * Types of `NftWallet.signTypedData`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace signTypedData {
  /**
   * What `NftWallet.signTypedData` signs.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters<
    T extends TypedData | Record<string, unknown> = TypedData,
    P extends keyof T | "EIP712Domain" = keyof T
  > extends Selection {
    /** The EIP-712 data, as viem takes it. */
    readonly typedData: TypedDataDefinition<T, P>
    /**
     * Who signs for the wallet.
     *
     * @default the client's account
     */
    readonly account?: Account | Address | undefined
  }

  /**
   * Options for `NftWallet.signTypedData`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options<
    T extends TypedData | Record<string, unknown> = TypedData,
    P extends keyof T | "EIP712Domain" = keyof T
  > extends Parameters<T, P> {
    /** Aborts the call: it rejects with `signal.reason`. A prompt that is open stays open. */
    readonly signal?: AbortSignal | undefined
  }
}

/**
 * Signs EIP-712 typed data as the NFT's wallet, such as an order or a token permit. The holder signs for free.
 *
 * **Details**
 *
 * The holder's wallet makes the signature with `eth_signTypedData_v4`. The rest is as in `NftWallet.signMessage`.
 *
 * **Gotchas**
 *
 * A signature can move money: a permit (ERC-2612), a transfer (ERC-3009) or an order spends what the NFT's wallet has,
 * without a transaction from it. Show the holder what they sign.
 *
 * **Example** (Signing a permit)
 *
 * ```ts
 * import { NftWallet } from "@awakened-fun/sdk"
 *
 * const signature = await NftWallet.signTypedData(awakened, {
 *   nft,
 *   typedData: { domain, types, primaryType: "Permit", message }
 * })
 * ```
 *
 * @see isValidSignature
 * @stability stable
 * @category signing
 * @since 0.1.0
 */
export const signTypedData = <
  const T extends TypedData | Record<string, unknown>,
  P extends keyof T | "EIP712Domain"
>(awakened: Awakened.Awakened, options: signTypedData.Options<T, P>): Promise<Hex> =>
  run(signing.signTypedData(awakened, options), options)

/**
 * Types of `NftWallet.isValidSignature`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace isValidSignature {
  /**
   * What `NftWallet.isValidSignature` checks.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters extends Selection {
    /** What was signed: `hashMessage` or `hashTypedData` from viem. */
    readonly hash: Hex
    readonly signature: Hex
  }

  /**
   * Options for `NftWallet.isValidSignature`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }
}

/**
 * Checks whether the NFT's wallet accepts a signature now: whether its holder made it.
 *
 * **Details**
 *
 * It asks `isValidSignature` on the ERC-6551 account (ERC-1271). For a wallet nobody created yet, it creates it first,
 * in the same read (ERC-6492). It always does so with this NFT's own call: a call the signature brings along is not run.
 *
 * **Gotchas**
 *
 * The holder's key signs, so the same signature is valid for the holder and for each of their NFT wallets. Put the
 * wallet's address in the text when it matters which one speaks, and a number used once so nobody can show it again.
 *
 * **Example** (Checking a login on a server)
 *
 * ```ts
 * import { NftWallet } from "@awakened-fun/sdk"
 * import { hashMessage } from "viem"
 *
 * const isAgent = await NftWallet.isValidSignature(awakened, { nft, hash: hashMessage(message), signature })
 * ```
 *
 * @see signMessage
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const isValidSignature = (awakened: Awakened.Awakened, options: isValidSignature.Options): Promise<boolean> =>
  run(signing.isValidSignature(awakened, options), options)

/**
 * What `NftWallet.lock` returns.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Locked {
  /** When the wallet can send again. */
  readonly until: Date
}

/**
 * Types of `NftWallet.lock`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace lock {
  /**
   * Options for `NftWallet.lock`: how long, or until when. **Nobody can end a lock early.**
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type Options =
    & Selection
    & (
      | {
        /** Counted from now, at most 365. There is no unlock, so there is no default. */
        readonly days: number
        readonly until?: undefined
      }
      | {
        /** At most 365 days from now. There is no unlock. */
        readonly until: Date
        readonly days?: undefined
      }
    )
}

/**
 * Locks the NFT's wallet for a time, so that a buyer of the NFT gets what is in it. **There is no unlock**: nobody can end
 * it early, the holder neither.
 *
 * **When to use**
 *
 * Use when the NFT is for sale, to promise that the holder does not empty the wallet first.
 *
 * **Details**
 *
 * - It calls `lock` on Tokenbound's ERC-6551 account. A wallet nobody created yet is created first.
 * - It stops every send from the wallet, new permissions, and another lock.
 * - Only the holder can do it, in a transaction of their own: not an account they allowed, and not through
 *   `NftWallet.via` or `NftWallet.sponsoredVia`. It fails with `AgentError` (`NotHolder`) for others, with
 *   `NftWalletError` (`NftWalletLocked`) for a wallet that is locked, and with `InputError` (`InvalidArgument`) for more than
 *   365 days.
 *
 * **Gotchas**
 *
 * The lock does not stop everything, so do not call a locked wallet safe:
 *
 * - **Payments by signature.** The holder can still sign for the wallet, and USDC and other tokens pay out for a signature
 *   (ERC-3009, ERC-2612, Permit2).
 * - **Allowances.** An address that may take tokens from the wallet still can, also after the NFT is sold.
 *   `NftWallet.getExposure` lists them.
 * - **Full access.** An address that the holder gave access (`NftWalletAccess`) can still sign for the wallet, and nobody
 *   can take that back until the lock ends.
 *
 * **Example** (Locking the wallet for a week)
 *
 * ```ts
 * import { NftWallet, Write } from "@awakened-fun/sdk"
 *
 * const { value } = await Write.send(awakened, NftWallet.lock({ nft, days: 7 }))
 * console.log("locked until", value.until)
 * ```
 *
 * @see getLock
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const lock: (options: lock.Options) => Write.Write<Locked, send.ErrorType> = locking.lock

/**
 * Types of `NftWallet.getLock`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace getLock {
  /**
   * Options for `NftWallet.getLock`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Selection {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }
}

/**
 * Reads when the lock of the NFT's wallet ends, or `null` when it is not locked.
 *
 * **Details**
 *
 * It reads `lockedUntil` on the ERC-6551 account. `NftWallet.lock` says what a lock does not stop.
 *
 * **Example** (Showing the lock)
 *
 * ```ts
 * import { NftWallet } from "@awakened-fun/sdk"
 *
 * const until = await NftWallet.getLock(awakened, { nft })
 * ```
 *
 * @see lock
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const getLock = (awakened: Awakened.Awakened, options: getLock.Options): Promise<Date | null> =>
  run(locking.getLock(awakened, options), options)

/**
 * Who may take what from the NFT's wallet, without its holder.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Exposure {
  /** ERC-20 tokens that `spender` may take, and how much of each. */
  readonly allowances: ReadonlyArray<
    { readonly token: Address; readonly spender: Address; readonly amount: bigint }
  >
  /** Single NFTs in the wallet that `spender` may take. */
  readonly nfts: ReadonlyArray<{ readonly address: Address; readonly tokenId: bigint; readonly spender: Address }>
  /** Collections (ERC-721 and ERC-1155) that `operator` may take everything of. */
  readonly operators: ReadonlyArray<{ readonly collection: Address; readonly operator: Address }>
  /**
   * `false` when the RPC does not serve the whole history: what is listed is true, and there can be more.
   */
  readonly isComplete: boolean
}

/**
 * Types of `NftWallet.getExposure`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getExposure {
  /**
   * What `NftWallet.getExposure` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters extends Selection {
    /**
     * The block to start from, when you know that the wallet is not older. It saves requests.
     *
     * @default 0
     */
    readonly fromBlock?: bigint | undefined
  }

  /**
   * Options for `NftWallet.getExposure`.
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
 * Lists who may take tokens and NFTs from the NFT's wallet. A lock does not stop them, and a sale of the NFT does not either:
 * show this to a buyer.
 *
 * **Details**
 *
 * - It reads the `Approval` and `ApprovalForAll` events of the wallet, newest first, in at most 100 requests and about 30
 *   seconds. Then it asks each contract what is allowed now, with `allowance`, `getApproved` and `isApprovedForAll`.
 * - Most public RPCs do not serve the whole history, and some are slow to say so. `isComplete` is `false` then. Use an RPC
 *   that indexes logs.
 * - To take an allowance back, send `approve` with 0 from the wallet, with `NftWallet.send` or `NftWallet.via`.
 *
 * **Gotchas**
 *
 * - Anybody can make a token that claims to have an allowance. Unknown tokens in the list are not a danger by themselves.
 * - A contract that reports approvals in its own way is not in the list, such as CryptoKitties, or Permit2 for what it
 *   allows others.
 *
 * **Example** (Warning a buyer)
 *
 * ```ts
 * import { NftWallet } from "@awakened-fun/sdk"
 *
 * const { allowances, isComplete, nfts, operators } = await NftWallet.getExposure(awakened, { nft })
 * const isClean = isComplete && allowances.length + nfts.length + operators.length === 0
 * ```
 *
 * @see lock
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getExposure = (awakened: Awakened.Awakened, options: getExposure.Options): Promise<Exposure> =>
  run(exposure.getExposure(awakened, options), options)
