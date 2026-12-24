import * as Effect from "effect/Effect"
import { type Chain, createClient } from "viem"
import { getChainId, switchChain } from "viem/actions"

import type * as Awakened from "../../Awakened.ts"
import * as WalletError from "../../WalletError.ts"
import { stateOf } from "../awakened/awakened.ts"
import { isLocalAccount, transportOf, type WalletClient } from "../awakened/wallet.ts"
import { type CallError, fromViem } from "../errors/fromViem.ts"

// The wallet's client keeps the chain it was made with. viem compares a client's chain with the wallet's before each
// transaction, so one with the right chain never sends on another that the user switched to.
const through = (wallet: WalletClient, chain: Chain | undefined): WalletClient =>
  createClient({
    account: wallet.account,
    chain,
    dataSuffix: wallet.dataSuffix,
    transport: transportOf(wallet)
  })

/**
 * `wallet` on `chainId`: as it is when it is there already, otherwise after asking it to switch
 * (`wallet_switchEthereumChain`). A wallet that refuses, cannot switch, or may not be asked (`switchChain: false`)
 * fails with `ChainMismatch`.
 *
 * @internal
 */
export const onChain = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  wallet: WalletClient,
  chainId: number
): Effect.fn.Return<WalletClient, CallError> {
  const state = stateOf(awakened)
  const context = { chainId }
  // A local account's client is made for its chain. A wallet's client keeps the chain it was made with while the
  // user switches in the wallet, so the wallet is asked.
  const actualChainId = isLocalAccount(wallet.account) && wallet.chain !== undefined
    ? wallet.chain.id
    : yield* Effect.tryPromise({ try: () => getChainId(wallet), catch: (error) => fromViem(error, context) })
  if (actualChainId === chainId) return wallet.chain?.id === chainId ? wallet : through(wallet, state.chainOf(chainId))

  const mismatch = (cause?: unknown) =>
    new WalletError.WalletError({
      reason: new WalletError.ChainMismatch({ expectedChainId: chainId, actualChainId, cause }),
      ...context
    })
  if (!state.switchChain) return yield* mismatch()

  yield* Effect.tryPromise({ try: () => switchChain(wallet, { id: chainId }), catch: mismatch })

  return through(wallet, state.chainOf(chainId))
})
