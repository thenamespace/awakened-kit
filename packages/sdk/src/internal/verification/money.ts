import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import { type Address, isAddressEqual } from "viem"

import * as ChainError from "../../ChainError.ts"
import type * as Verification from "../../Verification.ts"
import type { ReadError } from "../errors/fromViem.ts"
import type { NftContext } from "../nft/reader.ts"
import { readAllowed } from "../nftWallet/access.ts"
import { isWalletCreated, readAccountToken } from "../nftWallet/address.ts"
import { readPaymentAddress } from "../payments/get.ts"
import { check, failed, passed, skipped, warning } from "./check.ts"

const manyHolders = skipped("The token can have many holders, so it has no wallet and no single holder.")

/**
 * Whether the NFT's wallet says it is this NFT's. `wallet` is `null` for a token many can hold.
 *
 * @internal
 */
export const walletCheck = (
  context: NftContext,
  wallet: Effect.Effect<Address | null, ReadError>
): Effect.Effect<Verification.Check> =>
  check(
    "wallet.address",
    Effect.gen(function*() {
      const address = yield* wallet
      if (address === null) return manyHolders

      const token = yield* readAccountToken(context, address)
      if (token === undefined) return skipped("The NFT's wallet is not created yet.")

      const { nft } = context

      return token.chainId === nft.chainId && token.tokenId === nft.tokenId &&
          isAddressEqual(token.address, nft.address)
        ? passed(`${address} is the NFT's wallet.`)
        : failed(`${address} is the wallet of another NFT.`)
    })
  )

// An RPC that indexes logs answers one request for the whole history. The others would keep `Agent.verify` waiting.
const maxLogRequests = 1
const maxLogDuration = "2 seconds"

/**
 * Whether somebody next to the holder can use the NFT's wallet.
 *
 * @internal
 */
export const accessCheck = (
  context: NftContext,
  wallet: Effect.Effect<Address | null, ReadError>
): Effect.Effect<Verification.Check> =>
  check(
    "wallet.access",
    Effect.gen(function*() {
      const address = yield* wallet
      if (address === null) return manyHolders
      if (!(yield* isWalletCreated(context, address))) return skipped("The NFT's wallet is not created yet.")

      const { addresses, isComplete } = yield* readAllowed(context, address, BigInt(0), maxLogRequests).pipe(
        Effect.timeoutOrElse({
          duration: maxLogDuration,
          orElse: () => Effect.succeed({ addresses: [], isComplete: false })
        })
      )
      if (addresses.length > 0) {
        return warning(`${Arr.join(addresses, ", ")} can use the NFT's wallet: take all it has, and sign for it.`)
      }
      if (isComplete) return passed("Only the holder can use the NFT's wallet.")

      return yield* new ChainError.ChainError({
        reason: new ChainError.LogRangeTooLarge({ detail: "it does not serve the whole history of the wallet" }),
        ...context.reader.context,
        contract: address
      })
    })
  )

/** @internal */
export const paymentsCheck = (
  context: NftContext,
  agentId: bigint,
  holder: Address | null,
  wallet: Effect.Effect<Address | null, ReadError>
): Effect.Effect<Verification.Check> =>
  check(
    "payments.address",
    Effect.gen(function*() {
      const [address, own] = yield* Effect.all([readPaymentAddress(context, agentId), wallet], {
        concurrency: "unbounded"
      })
      if (address === null) return skipped("The agent has no payment address.")
      if (holder === null || own === null) return manyHolders
      if (isAddressEqual(address, own)) return passed("The agent is paid into the NFT's wallet.")

      return isAddressEqual(address, holder)
        ? passed("The agent is paid at its holder's address.")
        : warning(`The agent is paid at ${address}, which is neither its holder's nor the NFT's wallet.`)
    })
  )
