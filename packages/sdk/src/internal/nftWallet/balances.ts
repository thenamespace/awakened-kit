import * as Effect from "effect/Effect"
import { erc20Abi } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as NftWallet from "../../NftWallet.ts"
import { nativeBalance, readContract } from "../rpc/readContract.ts"
import { contextOf, walletAddress } from "./address.ts"

/** @internal */
export const getBalances = Effect.fn("NftWallet.getBalances")(function*(
  awakened: Awakened.Awakened,
  options: NftWallet.getBalances.Parameters
): Effect.fn.Return<NftWallet.Balances, NftWallet.ErrorType> {
  const context = yield* contextOf(awakened, options, "NftWallet.getBalances")
  const { reader } = context
  const address = yield* walletAddress(context, options)
  const [native, tokens] = yield* Effect.all([
    nativeBalance(reader, address),
    Effect.forEach(
      options.tokens ?? [],
      (token) =>
        Effect.map(
          readContract(reader, { address: token, abi: erc20Abi, functionName: "balanceOf", args: [address] }),
          (amount) => ({ token, amount })
        ),
      { concurrency: "unbounded" }
    )
  ], { concurrency: "unbounded" })

  return { address, native, tokens }
})
