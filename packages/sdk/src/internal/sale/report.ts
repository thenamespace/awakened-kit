import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import { type Address, erc20Abi, isAddressEqual } from "viem"

import * as AgentError from "../../AgentError.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as Sale from "../../Sale.ts"
import { nftAbi } from "../abis.ts"
import { loadFile } from "../agentFile/load.ts"
import { inFile } from "../endpoints/endpoints.ts"
import { requireAddress } from "../errors/invalidArgument.ts"
import { findAgents, readFileUrl } from "../identity/find.ts"
import { isConfirmed } from "../name/ens.ts"
import { ensNameOf } from "../name/get.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { walletAddress } from "../nftWallet/address.ts"
import { readLock } from "../nftWallet/control.ts"
import { readExposure } from "../nftWallet/exposure.ts"
import { requireBlock } from "../nftWallet/history.ts"
import { readPaymentAddress } from "../payments/get.ts"
import { currentBlock } from "../rpc/block.ts"
import { nativeBalance, probeContract, readContract } from "../rpc/readContract.ts"
import { warningsOf } from "./warnings.ts"

/**
 * The NFT's holder. A token many people can hold fails with `NoSingleOwner`: it has no wallet, and no sale hands it over.
 *
 * @internal
 */
export const holderOf = Effect.fnUntraced(function*(context: NftContext) {
  const { holder, standard } = yield* readToken(context)
  if (holder !== null) return holder

  return yield* new AgentError.AgentError({
    reason: new AgentError.NoSingleOwner({ standard }),
    ...context.reader.context,
    contract: context.nft.address
  })
})

const readContents = (
  { reader }: NftContext,
  wallet: Address,
  { nfts = [], tokens = [] }: Sale.getReport.Parameters
) =>
  Effect.all({
    native: nativeBalance(reader, wallet),
    tokens: Effect.map(
      Effect.forEach(tokens, (token) =>
        Effect.map(
          readContract(reader, { address: token, abi: erc20Abi, functionName: "balanceOf", args: [wallet] }),
          (amount) => ({ token, amount })
        ), { concurrency: "unbounded" }),
      Arr.filter(({ amount }) => amount > BigInt(0))
    ),
    nfts: Effect.map(
      Effect.forEach(nfts, ({ address, tokenId }) =>
        Effect.map(
          probeContract(reader, { address, abi: nftAbi, functionName: "ownerOf", args: [tokenId] }),
          (holder) => holder !== undefined && isAddressEqual(holder, wallet) ? [{ address, tokenId }] : []
        ), { concurrency: "unbounded" }),
      Arr.flatten
    )
  }, { concurrency: "unbounded" })

/**
 * The addresses of others that the NFT's agents are paid at. The NFT's own wallet is not among them: the buyer gets it.
 *
 * @internal
 */
export const paidElsewhere = Effect.fnUntraced(function*(
  context: NftContext,
  agentIds: ReadonlyArray<bigint>,
  wallet: Address
) {
  const paid = yield* Effect.forEach(
    agentIds,
    (agentId) => Effect.map(readPaymentAddress(context, agentId), (address) => ({ agentId, address })),
    { concurrency: "unbounded" }
  )

  return Arr.flatMap(
    paid,
    ({ address, agentId }) => address === null || isAddressEqual(address, wallet) ? [] : [{ agentId, address }]
  )
})

// The file and ENS are other people's servers. One that is down must not hide the rest.
const readProfile = Effect.fnUntraced(function*(context: NftContext, agentId: bigint | undefined) {
  const { reader } = context
  const none = { endpoints: {}, fileUrl: null, ensName: null, unread: [] as ReadonlyArray<string> }
  const url = agentId === undefined ? "" : (yield* readFileUrl(context, agentId)).trim()
  if (agentId === undefined || url === "") return none

  // What is not on a server cannot change after the sale. A name of IPNS can.
  const fileUrl = /^(https?|ipns):/iu.test(url) ? url : null
  const file = yield* Effect.result(loadFile(reader.awakened, url, reader.context))
  if (Result.isFailure(file)) return { ...none, fileUrl, unread: ["the agent's file"] }

  const profile = { ...none, fileUrl, endpoints: inFile(file.success) }
  const claimed = yield* ensNameOf(file.success, reader.context)
  if (claimed === null) return profile

  const confirmed = yield* Effect.result(isConfirmed(context, agentId, claimed))
  if (Result.isFailure(confirmed)) return { ...profile, unread: ["the agent's name"] }

  return { ...profile, ensName: confirmed.success ? claimed : null }
})

/** @internal */
export const getReport = Effect.fn("Sale.getReport")(function*(
  awakened: Awakened.Awakened,
  options: Sale.getReport.Parameters
): Effect.fn.Return<Sale.Report, Sale.getReport.ErrorType> {
  const { fromBlock = BigInt(0), nfts = [], tokens = [] } = options
  const current = yield* nftContext(awakened, options.nft, { operation: "Sale.getReport" })
  const where = current.reader.context
  yield* requireBlock(fromBlock, where)
  yield* Effect.forEach(tokens, (token) => requireAddress("tokens", token, where), { discard: true })
  yield* Effect.forEach(nfts, ({ address }) => requireAddress("nfts", address, where), { discard: true })
  const blockNumber = yield* currentBlock(current.reader)
  const context = { ...current, reader: { ...current.reader, blockNumber } }
  const address = walletAddress(context, { nft: context.nft })
  const [holder, agents] = yield* Effect.all([
    holderOf(context),
    findAgents(context)
  ], { concurrency: "unbounded" })
  const agentIds = Arr.map(agents, ({ agentId }) => agentId)
  const [comesWith, until, exposure, paid, { unread, ...profile }] = yield* Effect.all([
    readContents(context, address, options),
    readLock(context, address),
    readExposure(context, address, fromBlock),
    paidElsewhere(context, agentIds, address),
    readProfile(context, agentIds[0])
  ], { concurrency: "unbounded" })
  const report = {
    nft: context.nft,
    blockNumber,
    holder,
    agentIds,
    comesWith,
    wallet: { address, lockedUntil: until ?? null, exposure },
    staysWithSeller: { ...profile, paymentAddresses: Arr.dedupe(Arr.map(paid, (agent) => agent.address)) }
  }

  return {
    ...report,
    warnings: warningsOf({
      ...report,
      unread: exposure.isComplete ? unread : ["everybody who may take from the NFT's wallet", ...unread]
    })
  }
})
