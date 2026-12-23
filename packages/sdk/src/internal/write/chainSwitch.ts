import * as Effect from "effect/Effect"
import { createClient, custom } from "viem"
import { getChainId, switchChain } from "viem/actions"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as WalletError from "../../WalletError.ts"
import { stateOf } from "../awakened/awakened.ts"
import { isLocalAccount, type WalletClient } from "../awakened/wallet.ts"
import { fromViem } from "../errors/fromViem.ts"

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
): Effect.fn.Return<WalletClient, AwakenedError.AwakenedError> {
  const state = stateOf(awakened)
  const context = { chainId }
  // A local account's client is made for its chain. A wallet's client keeps the chain it was made with while the
  // user switches in the wallet, so the wallet is asked.
  const actualChainId = isLocalAccount(wallet.account) && wallet.chain !== undefined
    ? wallet.chain.id
    : yield* Effect.tryPromise({ try: () => getChainId(wallet), catch: (error) => fromViem(error, context) })
  if (actualChainId === chainId) return wallet

  const mismatch = (cause?: unknown) =>
    new WalletError.WalletError({
      reason: new WalletError.ChainMismatch({ expectedChainId: chainId, actualChainId, cause }),
      ...context
    })
  if (!state.switchChain) return yield* mismatch()

  yield* Effect.tryPromise({ try: () => switchChain(wallet, { id: chainId }), catch: mismatch })

  // The wallet's client keeps the chain it was made on; sign through it on the new chain.
  return createClient({
    account: wallet.account,
    chain: state.chainOf(chainId),
    transport: custom({ request: wallet.request })
  })
})
