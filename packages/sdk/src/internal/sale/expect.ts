import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import { type Address, encodeFunctionData, erc20Abi, isAddressEqual, maxUint256 } from "viem"

import type * as InputError from "../../InputError.ts"
import type * as Plan from "../../Plan.ts"
import type * as Sale from "../../Sale.ts"
import * as SaleError from "../../SaleError.ts"
import { nftAbi } from "../abis.ts"
import { fromRead, isRevert, type ReadError } from "../errors/fromViem.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { standardOf } from "../nft/token.ts"
import { walletAddress } from "../nftWallet/address.ts"
import { transferData } from "../nftWallet/send.ts"
import { isExhausted } from "../rpc/batch.ts"
import { call, nativeBalance, probeContract } from "../rpc/readContract.ts"
import type { Explainer } from "../write/explain.ts"

interface Expected {
  readonly native: bigint
  readonly tokens: ReadonlyArray<{ readonly token: Address; readonly amount: bigint }>
  readonly nfts: ReadonlyArray<{ readonly address: Address; readonly tokenId: bigint }>
}

/**
 * What the buyer expects, without the zeros of a report, or `undefined` when that is nothing.
 *
 * @internal
 */
export const expectedOf = Effect.fnUntraced(function*(
  { reader: { context } }: NftContext,
  { native = BigInt(0), nfts = [], tokens = [] }: Sale.Contents
): Effect.fn.Return<Expected | undefined, InputError.InputError> {
  for (const amount of [native, ...Arr.map(tokens, ({ amount }) => amount)]) {
    if (amount < BigInt(0) || amount > maxUint256) {
      return yield* invalidArgument("expect", amount, "nobody has that amount", context)
    }
  }
  yield* Effect.forEach(tokens, ({ token }) => requireAddress("expect.tokens", token, context), { discard: true })
  yield* Effect.forEach(nfts, ({ address }) => requireAddress("expect.nfts", address, context), { discard: true })
  const wanted = Arr.filter(tokens, ({ amount }) => amount > BigInt(0))

  return native === BigInt(0) && wanted.length === 0 && nfts.length === 0 ? undefined : { native, nfts, tokens: wanted }
})

const gone = (fields: ConstructorParameters<typeof SaleError.ContentGone>[0]) => new SaleError.ContentGone(fields)

/**
 * The first thing the buyer expects that the NFT's wallet does not hold now.
 *
 * @internal
 */
export const findGone = Effect.fnUntraced(function*(
  { reader }: NftContext,
  wallet: Address,
  { native, nfts, tokens }: Expected
): Effect.fn.Return<SaleError.ContentGone | undefined, ReadError> {
  const available = yield* nativeBalance(reader, wallet)
  if (available < native) return gone({ token: null, expected: native, available })

  for (const { amount, token } of tokens) {
    const held = yield* probeContract(reader, {
      address: token,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [wallet]
    })
    if (held === undefined || held < amount) return gone({ token, expected: amount, available: held ?? BigInt(0) })
  }

  for (const { address, tokenId } of nfts) {
    const holder = yield* probeContract(reader, { address, abi: nftAbi, functionName: "ownerOf", args: [tokenId] })
    if (holder === undefined || !isAddressEqual(holder, wallet)) {
      return gone({ token: address, tokenId, expected: BigInt(1), available: BigInt(0) })
    }
  }

  return undefined
})

/**
 * Fails for a token whose `transfer` does not revert when the sender has too little: it would prove nothing. Some return
 * `false` instead, or an error's number, and the NFT's wallet does not look at that.
 *
 * @internal
 */
export const requireProof = Effect.fnUntraced(function*(
  { reader }: NftContext,
  wallet: Address,
  { tokens }: Expected
): Effect.fn.Return<void, InputError.InputError | ReadError> {
  yield* Effect.forEach(tokens, ({ token }) =>
    Effect.gen(function*() {
      const held = yield* probeContract(reader, {
        address: token,
        abi: erc20Abi,
        functionName: "balanceOf",
        args: [wallet]
      })
      // `findGone` says that it is no token.
      if (held === undefined || held === maxUint256) return
      // Twice as much, because a token that counts in shares rounds.
      const tooMuch = held > maxUint256 / BigInt(2) ? maxUint256 : held * BigInt(2) + BigInt(1)
      const data = encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [wallet, tooMuch] })
      const fails = yield* call(reader, { from: wallet, to: token, data }).pipe(
        Effect.as(false),
        Effect.catchIf(({ cause }) => isRevert(cause) || isExhausted(cause), () => Effect.succeed(true)),
        Effect.mapError(({ cause }) =>
          fromRead(cause, { ...reader.context, contract: token, functionName: "eth_call" })
        )
      )
      if (fails) return

      return yield* invalidArgument(
        "expect.tokens",
        token,
        "its `transfer` does not fail when there is too little, so the purchase could not prove it",
        reader.context
      )
    }), { concurrency: "unbounded", discard: true })
})

/**
 * What the NFT's wallet does so that the purchase fails without its content: it sends each thing to itself. That needs no
 * contract of our own.
 *
 * @internal
 */
export const proofCalls = Effect.fnUntraced(function*(
  context: NftContext,
  wallet: Address,
  { native, nfts, tokens }: Expected
): Effect.fn.Return<ReadonlyArray<Plan.Call>, ReadError> {
  const items = yield* Effect.forEach(nfts, (item) =>
    Effect.map(
      standardOf({ ...context, nft: { ...context.nft, ...item } }),
      (standard) => ({ to: item.address, data: transferData(standard, { item, to: wallet }, wallet), value: BigInt(0) })
    ), { concurrency: "unbounded" })

  return [
    ...(native === BigInt(0) ? [] : [{ to: wallet, data: "0x", value: native } as const]),
    ...Arr.map(tokens, ({ amount, token }) => ({
      to: token,
      data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [wallet, amount] }),
      value: BigInt(0)
    })),
    ...items
  ]
})

/**
 * Explains a purchase that failed because the seller emptied the NFT's wallet after it was planned.
 *
 * @internal
 */
export const explainGone = (
  { expect, listing: { nft } }: Pick<Sale.buy.Options, "expect" | "listing">
): Explainer<SaleError.SaleError> =>
({ context: where, reader }) =>
  Effect.gen(function*() {
    const context = yield* nftContext(reader.awakened, nft, where)
    const expected = yield* expectedOf(context, expect ?? {})
    if (expected === undefined) return Option.none()

    const reason = yield* findGone(context, walletAddress(context, { nft }), expected)

    return reason === undefined ? Option.none() : Option.some(new SaleError.SaleError({ reason, ...where }))
  }).pipe(Effect.orElseSucceed(() => Option.none()))
