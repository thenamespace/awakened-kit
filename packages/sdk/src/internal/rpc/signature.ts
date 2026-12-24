import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import {
  type Address,
  erc1271Abi,
  type Hex,
  isAddressEqual,
  isErc6492Signature,
  parseErc6492Signature,
  recoverAddress
} from "viem"

import type { ReadError } from "../errors/fromViem.ts"
import { probeContract } from "./readContract.ts"
import type { Reader } from "./reader.ts"

/**
 * A signature without the call ERC-6492 lets a signer put around it. That call is the signer's own and runs before the
 * check: it could buy an NFT, and sign as its holder, for as long as the check takes.
 *
 * @internal
 */
export const withoutCall = (signature: Hex): Hex =>
  isErc6492Signature(signature)
    // Only its end is checked, so the rest can be anything.
    ? Result.getOrElse(Result.try(() => parseErc6492Signature(signature).signature), () => signature)
    : signature

/**
 * Whether the contract at `address` accepts a signature as its own (ERC-1271).
 *
 * @internal
 */
export const isAcceptedBy = (
  reader: Reader,
  { address, hash, signature }: { readonly address: Address; readonly hash: Hex; readonly signature: Hex }
): Effect.Effect<boolean, ReadError> =>
  Effect.map(
    probeContract(reader, {
      address,
      abi: erc1271Abi,
      functionName: "isValidSignature",
      args: [hash, withoutCall(signature)]
    }),
    // What ERC-1271 answers for "yes".
    (answer) => answer === "0x1626ba7e"
  )

/**
 * Whether an account signed `hash`: its key, or the contract at its address. A contract nobody deployed yet has signed
 * nothing.
 *
 * @internal
 */
export const isSignedBy = (
  reader: Reader,
  signed: { readonly address: Address; readonly hash: Hex; readonly signature: Hex }
): Effect.Effect<boolean, ReadError> =>
  Effect.tryPromise(() => recoverAddress(signed)).pipe(
    Effect.map((signer) => isAddressEqual(signer, signed.address)),
    // Not the shape of a key's signature.
    Effect.orElseSucceed(() => false),
    Effect.flatMap((isKey) => isKey ? Effect.succeed(true) : isAcceptedBy(reader, signed))
  )
