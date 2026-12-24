import * as Effect from "effect/Effect"
import {
  type Account,
  type Address,
  concatHex,
  hashMessage,
  hashTypedData,
  type Hex,
  isAddressEqual,
  numberToHex,
  pad,
  parseSignature,
  recoverAddress,
  serializeErc6492Signature,
  serializeSignature,
  type TypedDataDefinition
} from "viem"
import { signMessage as signMessageWith, signTypedData as signTypedDataWith, verifyHash } from "viem/actions"

import type * as Awakened from "../../Awakened.ts"
import * as InputError from "../../InputError.ts"
import type * as NftWallet from "../../NftWallet.ts"
import { fromRead, fromViem } from "../errors/fromViem.ts"
import { nftContext } from "../nft/reader.ts"
import { isAcceptedBy, withoutCall } from "../rpc/signature.ts"
import { resolveSigner, type Signer } from "../write/signer.ts"
import { contextOf, isWalletCreated, walletAddress } from "./address.ts"
import { requireUser } from "./control.ts"
import { createCall } from "./create.ts"

/**
 * A key's signature with its last byte as contracts expect it, 27 or 28, or `undefined` when no key of `signer` made it.
 * Some wallets answer with 0 or 1.
 *
 * @internal
 */
export const keySignature = (signature: Hex, hash: Hex, signer: Address): Effect.Effect<Hex | undefined> =>
  Effect.tryPromise(() => recoverAddress({ hash, signature })).pipe(
    Effect.map((recovered) =>
      isAddressEqual(recovered, signer) ? serializeSignature(parseSignature(signature)) : undefined
    ),
    Effect.orElseSucceed(() => undefined)
  )

// How the wallet asks a contract that holds the NFT, such as a Safe: its address, where its signature starts, and a 0
// where a key's signature has its last byte.
const contractSignature = (signature: Hex, signer: Address): Hex =>
  concatHex([pad(signer), numberToHex(65, { size: 32 }), "0x00", signature])

/**
 * What an NFT's wallet accepts of a signature `signer` made over `hash`: a key's, or a contract's such as a Safe's.
 *
 * @internal
 */
export const acceptedSignature = (signature: Hex, hash: Hex, signer: Address): Effect.Effect<Hex> =>
  Effect.map(
    // The NFT's wallet reads a last byte of 0 as "a contract signed".
    keySignature(signature, hash, signer),
    (fromKey) => fromKey ?? contractSignature(signature, signer)
  )

const signWith = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  options: NftWallet.Selection & { readonly account?: Account | Address | undefined },
  request: {
    readonly operation: string
    readonly functionName: string
    readonly hash: Hex
    readonly sign: (signer: Signer) => Promise<Hex>
  }
): Effect.fn.Return<Hex, NftWallet.signMessage.ErrorType> {
  const { functionName, hash, operation, sign } = request
  const context = yield* nftContext(awakened, options.nft, { operation })
  const signer = yield* resolveSigner(awakened, context.nft.chainId, options.account)
  const { isCreated } = yield* requireUser(context, options, signer.address)
  const signature = yield* Effect.tryPromise({
    try: () => sign(signer),
    catch: (cause) => fromViem(cause, { ...context.reader.context, account: signer.address, functionName })
  })
  const accepted = yield* acceptedSignature(signature, hash, signer.address)
  if (isCreated) return accepted

  // ERC-6492: whoever checks it creates the wallet first, in the same call.
  const { data, to } = createCall(context, options)

  return serializeErc6492Signature({ address: to, data, signature: accepted })
})

/** @internal */
export const signMessage = Effect.fn("NftWallet.signMessage")(function*(
  awakened: Awakened.Awakened,
  options: NftWallet.signMessage.Parameters
): Effect.fn.Return<Hex, NftWallet.signMessage.ErrorType> {
  const { message } = options

  return yield* signWith(awakened, options, {
    operation: "NftWallet.signMessage",
    functionName: "personal_sign",
    hash: hashMessage(message),
    sign: ({ account, wallet }) => signMessageWith(wallet, { account, message })
  })
})

/** @internal */
export const signTypedData = Effect.fn("NftWallet.signTypedData")(function*(
  awakened: Awakened.Awakened,
  options: Omit<NftWallet.signMessage.Parameters, "message"> & { readonly typedData: object }
): Effect.fn.Return<Hex, NftWallet.signMessage.ErrorType> {
  const operation = "NftWallet.signTypedData"
  // The public function matched the data to its types.
  const typedData = options.typedData as TypedDataDefinition
  const hash = yield* Effect.try({
    try: () => hashTypedData(typedData),
    catch: (cause) =>
      new InputError.InputError({
        reason: new InputError.InvalidArgument({ argument: "typedData", input: typedData, cause }),
        operation
      })
  })

  return yield* signWith(awakened, options, {
    operation,
    functionName: "eth_signTypedData_v4",
    hash,
    sign: ({ account, wallet }) => signTypedDataWith(wallet, { ...typedData, account })
  })
})

/** @internal */
export const isValidSignature = Effect.fn("NftWallet.isValidSignature")(function*(
  awakened: Awakened.Awakened,
  options: NftWallet.isValidSignature.Parameters
): Effect.fn.Return<boolean, NftWallet.ErrorType> {
  const { hash, signature } = options
  const context = yield* contextOf(awakened, options, "NftWallet.isValidSignature")
  const { reader } = context
  const address = walletAddress(context, options)
  if (yield* isWalletCreated(context, address)) return yield* isAcceptedBy(reader, { address, hash, signature })

  const { data, to } = createCall(context, options)

  return yield* Effect.tryPromise({
    // Creates the wallet with this NFT's own call, whatever call the signature came with.
    try: () =>
      verifyHash(reader.client, {
        address,
        hash,
        signature: withoutCall(signature),
        factory: to,
        factoryData: data
      }),
    catch: (cause) => fromRead(cause, { ...reader.context, contract: address, functionName: "isValidSignature" })
  })
})
