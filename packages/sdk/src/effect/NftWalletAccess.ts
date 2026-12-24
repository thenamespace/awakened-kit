/**
 * Other addresses that may use the NFT's wallet, with the client read from the `Awakened` service and failures in the error
 * channel. Import `@awakened-fun/sdk/effect/NftWalletAccess`.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as internal from "../internal/nftWallet/access.ts"
import type * as NftWallet from "../NftWallet.ts"
import * as Root from "../NftWalletAccess.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * Who may use the wallet; see `NftWalletAccess.Listed` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Listed = Root.Listed

/**
 * Lets an address do **everything** with the NFT's wallet; see `NftWalletAccess.allow` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const allow: (options: Root.allow.Options) => Write.Write<void, NftWallet.send.ErrorType> = Root.allow

/**
 * Takes the access of an address back; see `NftWalletAccess.remove` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const remove: (options: Root.remove.Options) => Write.Write<void, NftWallet.send.ErrorType> = Root.remove

/**
 * Checks whether the present holder gave an address access; see `NftWalletAccess.isAllowed` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const isAllowed = (
  options: Root.isAllowed.Parameters
): Effect.Effect<boolean, NftWallet.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => internal.isAllowed(awakened, options))

/**
 * Lists the addresses that have access to the NFT's wallet now; see `NftWalletAccess.list` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const list = (
  options: Root.list.Parameters
): Effect.Effect<Root.Listed, NftWallet.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => internal.list(awakened, options))
