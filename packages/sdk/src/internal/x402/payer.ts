import * as Effect from "effect/Effect"
import { type Account, type Address, hashTypedData, type Hex, type TypedDataDefinition } from "viem"
import { signTypedData as signTypedDataWith } from "viem/actions"

import type * as Awakened from "../../Awakened.ts"
import type * as NftWallet from "../../NftWallet.ts"
import * as NftWalletError from "../../NftWalletError.ts"
import { type CallError, fromViem } from "../errors/fromViem.ts"
import type { NftContext } from "../nft/reader.ts"
import { isWalletCreated, walletAddress } from "../nftWallet/address.ts"
import { keySignature, signTypedData } from "../nftWallet/signature.ts"
import type { Reader } from "../rpc/reader.ts"
import { resolveSigner } from "../write/signer.ts"

/**
 * An address that signs EIP-712 data, as a contract would check it.
 *
 * @internal
 */
export interface Payer {
  readonly address: Address
  readonly sign: (typedData: TypedDataDefinition) => Effect.Effect<Hex, NftWallet.signMessage.ErrorType>
}

/**
 * `given`, or the client's account.
 *
 * @internal
 */
export const accountPayer = Effect.fnUntraced(function*(
  { awakened, chainId, context }: Reader,
  given: Account | Address | undefined
): Effect.fn.Return<Payer, CallError> {
  const { account, address, wallet } = yield* resolveSigner(awakened, chainId, given)

  return {
    address,
    sign: (typedData) =>
      Effect.tryPromise({
        try: () => signTypedDataWith(wallet, { ...typedData, account }),
        catch: (cause) => fromViem(cause, { ...context, account: address, functionName: "eth_signTypedData_v4" })
      }).pipe(
        // A contract account's own signature stays as it is.
        Effect.flatMap((signature) =>
          Effect.map(keySignature(signature, hashTypedData(typedData), address), (fromKey) => fromKey ?? signature)
        )
      )
  }
})

/**
 * The NFT's own wallet, for which its holder signs. Whoever checks the signature asks the wallet, so it has to exist.
 *
 * @internal
 */
export const nftWalletPayer = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  context: NftContext,
  account: Account | Address | undefined
): Effect.fn.Return<Payer, CallError | NftWalletError.NftWalletError> {
  const { nft, reader } = context
  const address = yield* walletAddress(context, { nft })
  if (!(yield* isWalletCreated(context, address))) {
    return yield* new NftWalletError.NftWalletError({
      reason: new NftWalletError.NftWalletNotCreated({ address }),
      ...reader.context
    })
  }

  return { address, sign: (typedData) => signTypedData(awakened, { nft, account, typedData }) }
})
