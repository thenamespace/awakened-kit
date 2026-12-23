import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"
import { type Account, type Address, type Chain, type Client, createClient, type Transport } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as ConfigError from "../../ConfigError.ts"
import { fromViem } from "../errors/fromViem.ts"
import type { Routes } from "./chains.ts"

/**
 * A viem client that can sign.
 *
 * @internal
 */
export type WalletClient = Client<Transport, Chain | undefined, Account | undefined>

/**
 * A viem client the SDK's options took, as the viem client it is.
 *
 * @internal
 */
// `ViemClientLike` drops viem's generic members only to keep app type checking cheap; every value is a viem client.
export const asClient = (client: Awakened.ViemClientLike): WalletClient => client as WalletClient

/**
 * Whether `account` is a local account, which signs without a wallet.
 *
 * @internal
 */
export const isLocalAccount = (account: Account | Address | undefined): account is Account =>
  Predicate.isObject(account) && account.type === "local"

/**
 * The address of a signer option: an account's, or the address itself.
 *
 * @internal
 */
export function addressOf(account: Account | Address): Address
export function addressOf(account: Account | Address | undefined): Address | undefined
export function addressOf(account: Account | Address | undefined): Address | undefined {
  return Predicate.isObject(account) ? account.address : account
}

/**
 * The wallet that signs on `chainId`, on whatever chain it is: the configured wallet (or what its getter returns), or
 * a client for a local account. `undefined` when there is none. Writes switch it to the chain
 * (`internal/write/chainSwitch.ts`).
 *
 * @internal
 */
export const walletOn = (
  options: Awakened.Awakened.Options,
  { chainOf, transportOf }: Routes
) =>
(chainId: number): Effect.Effect<WalletClient | undefined, AwakenedError.AwakenedError> => {
  const { account, wallet } = options

  if (typeof wallet !== "function") {
    const configured = wallet === undefined ? undefined : asClient(wallet)
    const signer = account ?? configured?.account
    if (!isLocalAccount(signer) || configured?.chain?.id === chainId) return Effect.succeed(configured)

    // A local account signs on any chain itself, through that chain's transport: a viem client made for one chain
    // cannot switch to another, but its account can sign there.
    const transport = transportOf(chainId)

    return transport === undefined
      ? Effect.fail(new ConfigError.ConfigError({ reason: new ConfigError.ChainNotConfigured({ chainId }), chainId }))
      : Effect.succeed(createClient({ account: signer, chain: chainOf(chainId), transport }))
  }

  return Effect.tryPromise({
    // The function may answer without a Promise.
    try: () => Promise.resolve(wallet(chainId)),
    catch: (error) => fromViem(error, { chainId })
  }).pipe(Effect.map((current) => current === undefined ? undefined : asClient(current)))
}
