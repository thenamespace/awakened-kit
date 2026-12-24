import * as Effect from "effect/Effect"
import { type Address, isAddressEqual, zeroAddress } from "viem"

import * as AgentError from "../../AgentError.ts"
import type * as Nft from "../../Nft.ts"
import type * as NftWallet from "../../NftWallet.ts"
import * as NftWalletError from "../../NftWalletError.ts"
import type * as Plan from "../../Plan.ts"
import { accountAbi, nftAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import type { NftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { blockTimestamp, probeContract } from "../rpc/readContract.ts"
import { isWalletCreated, readAccountToken, requireSingleOwner, walletAddress } from "./address.ts"
import { createCall, createsWallet } from "./create.ts"

/**
 * An NFT's wallet that its sender may use now.
 *
 * @internal
 */
export interface ControlledWallet {
  readonly address: Address
  readonly holder: Address | null
  /** The call that creates it, when nobody did yet. */
  readonly setup: ReadonlyArray<Plan.Call>
}

// A wallet can hold the NFT of another wallet, and so on. More levels than this are not worth the reads.
const maxDepth = 5

/**
 * The NFTs whose holders control `account`: the one it is the wallet of, the one whose wallet holds that, and so on. None
 * for an account that is no NFT's wallet.
 *
 * @internal
 */
export const nftsAbove = Effect.fnUntraced(function*(
  context: NftContext,
  account: Address
): Effect.fn.Return<{ readonly nfts: ReadonlyArray<Nft.Nft>; readonly root: Address }, ReadError> {
  const nfts: Array<Nft.Nft> = []
  let root = account
  while (nfts.length < maxDepth) {
    const nft = yield* readAccountToken(context, root)
    if (nft === undefined || nft.chainId !== context.nft.chainId) break
    nfts.push(nft)
    const holder = yield* probeContract(context.reader, {
      address: nft.address,
      abi: nftAbi,
      functionName: "ownerOf",
      args: [nft.tokenId]
    })
    if (holder === undefined) break
    root = holder
  }

  return { nfts, root }
})

const validSigner = "0x523e3260"

// The wallet's own rules: the holder, the holder of the NFT whose wallet holds this one, and accounts they allowed.
const mayUse = Effect.fnUntraced(function*(
  context: NftContext,
  wallet: { readonly address: Address; readonly isCreated: boolean },
  holder: Address,
  sender: Address
): Effect.fn.Return<boolean, ReadError> {
  if (isAddressEqual(holder, sender)) return true
  if (!wallet.isCreated) return isAddressEqual((yield* nftsAbove(context, holder)).root, sender)

  const answer = yield* probeContract(context.reader, {
    address: wallet.address,
    abi: accountAbi,
    functionName: "isValidSigner",
    args: [sender, "0x"]
  })

  return answer === validSigner
})

/**
 * When the wallet's lock ends, or `undefined` when it is not locked, or is a kind that has no lock.
 *
 * @internal
 */
export const readLock = Effect.fnUntraced(function*(
  { reader }: NftContext,
  address: Address
): Effect.fn.Return<Date | undefined, ReadError> {
  const [until, now] = yield* Effect.all([
    probeContract(reader, { address, abi: accountAbi, functionName: "lockedUntil" }),
    blockTimestamp(reader)
  ], { concurrency: "unbounded" })

  return until === undefined || until <= now ? undefined : new Date(Number(until) * 1000)
})

/**
 * The NFT's wallet, once `account` may use it: `NotHolder` otherwise. The wallet accepts its signatures then, even while it
 * is locked.
 *
 * @internal
 */
export const requireUser = Effect.fnUntraced(function*(
  context: NftContext,
  options: NftWallet.Selection,
  account: Address | undefined
): Effect.fn.Return<
  { readonly address: Address; readonly isCreated: boolean; readonly holder: Address | null },
  AgentError.AgentError | ReadError
> {
  const address = walletAddress(context, options)
  const [token, isCreated] = yield* Effect.all([readToken(context), isWalletCreated(context, address)], {
    concurrency: "unbounded"
  })
  yield* requireSingleOwner(context, token)
  const wallet = { address, isCreated }
  const { holder } = token
  if (account !== undefined && holder !== null && !(yield* mayUse(context, wallet, holder, account))) {
    return yield* new AgentError.AgentError({
      reason: new AgentError.NotHolder({ sender: account, holder, detail: "a delegate cannot use the wallet" }),
      ...context.reader.context,
      account
    })
  }

  return { ...wallet, holder }
})

/**
 * The NFT's wallet, once `sender` may send from it. Fails with `NotHolder` or `NftWalletLocked`.
 *
 * @internal
 */
export const requireWallet = Effect.fnUntraced(function*(
  context: NftContext,
  options: NftWallet.Selection,
  { earlier, sender }: { readonly earlier: ReadonlyArray<Plan.Plan>; readonly sender: Address | undefined }
): Effect.fn.Return<ControlledWallet, AgentError.AgentError | NftWalletError.NftWalletError | ReadError> {
  const { address, holder, isCreated } = yield* requireUser(context, options, sender)
  const until = isCreated ? yield* readLock(context, address) : undefined
  if (until !== undefined) {
    return yield* new NftWalletError.NftWalletError({
      reason: new NftWalletError.NftWalletLocked({ address, until }),
      ...context.reader.context,
      contract: address
    })
  }

  return { address, holder, setup: isCreated || createsWallet(earlier, address) ? [] : [createCall(context, options)] }
})

/**
 * Fails with `NotSupportedByWallet` for a contract of the app's own that lacks the function `probe` reads: a call of the
 * others would do nothing, or something else.
 *
 * @internal
 */
export const requireFeature = Effect.fnUntraced(function*(
  { contracts, reader }: NftContext,
  { implementation = contracts.accountImplementation }: NftWallet.Selection,
  { feature, probe }: { readonly feature: string; readonly probe: "lockedUntil" | "permissions" }
): Effect.fn.Return<void, NftWalletError.NftWalletError | ReadError> {
  if (isAddressEqual(implementation, contracts.accountImplementation)) return
  const contract = { address: implementation, abi: accountAbi } as const
  const answer = yield* probe === "lockedUntil"
    ? probeContract(reader, { ...contract, functionName: probe })
    : probeContract(reader, { ...contract, functionName: probe, args: [zeroAddress, zeroAddress] })
  if (answer !== undefined) return

  return yield* new NftWalletError.NftWalletError({
    reason: new NftWalletError.NotSupportedByWallet({ feature, implementation }),
    ...reader.context
  })
})

/**
 * Fails with `NotHolder` unless `sender` is the holder: the one at the end, when the NFT is in the wallet of another NFT.
 * Accounts the holder allowed can send from the wallet, and no more.
 *
 * @internal
 */
export const requireRoot = Effect.fnUntraced(function*(
  context: NftContext,
  holder: Address | null,
  sender: Address | undefined
): Effect.fn.Return<void, AgentError.AgentError | ReadError> {
  if (holder === null || sender === undefined) return
  const { root } = yield* nftsAbove(context, holder)
  if (isAddressEqual(root, sender)) return

  return yield* new AgentError.AgentError({
    reason: new AgentError.NotHolder({ sender, holder: root, detail: "only the holder can change the wallet's rules" }),
    ...context.reader.context,
    account: sender
  })
})
