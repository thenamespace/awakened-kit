import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"

import type * as Agent from "../../Agent.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as Identity from "../../Identity.ts"
import { loadFile } from "../agentFile/load.ts"
import { findAgents } from "../identity/find.ts"
import { readIdentity } from "../identity/get.ts"
import { isConfirmed } from "../name/ens.ts"
import { ensNameOf } from "../name/get.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { isWalletCreated, walletAddress } from "../nftWallet/address.ts"
import { readPaymentAddress } from "../payments/get.ts"
import { profileOf } from "./profile.ts"

// Each NFT is a few requests of its own, and an RPC refuses too many at once.
const concurrency = 10

const readWallet = Effect.fnUntraced(function*(context: NftContext) {
  const address = walletAddress(context, { nft: context.nft })

  return { address, isCreated: yield* isWalletCreated(context, address) }
})

const nothing = { profile: null, profileError: null, ensName: null, ensNameError: null }

// The file and ENS are other people's servers. One that is down must not hide the agent.
const readFile = Effect.fnUntraced(function*(context: NftContext, { agentId, fileUrl }: Identity.Identity) {
  const { awakened, context: where } = context.reader
  if (fileUrl.trim() === "") return nothing

  const loaded = yield* Effect.result(loadFile(awakened, fileUrl, where))
  if (Result.isFailure(loaded)) return { ...nothing, profileError: loaded.failure, ensNameError: loaded.failure }

  const file = { ...nothing, profile: profileOf(loaded.success, awakened.config.gateways) }
  const ensName = yield* ensNameOf(loaded.success, where)
  if (ensName === null) return file

  return Result.match(yield* Effect.result(isConfirmed(context, agentId, ensName)), {
    onFailure: (ensNameError) => ({ ...file, ensNameError }),
    onSuccess: (isConfirmed) => isConfirmed ? { ...file, ensName } : file
  })
})

const readAgent = Effect.fnUntraced(function*(context: NftContext) {
  const agents = yield* findAgents(context)
  if (!Arr.isReadonlyArrayNonEmpty(agents)) return { identity: null, paymentAddress: null, ...nothing }

  const [identity, paymentAddress] = yield* Effect.all([
    readIdentity(context, agents),
    readPaymentAddress(context, agents[0].agentId)
  ], { concurrency: "unbounded" })

  return { identity, paymentAddress, ...yield* readFile(context, identity) }
})

/** @internal */
export const get = Effect.fn("Agent.get")(function*(
  awakened: Awakened.Awakened,
  options: Agent.get.Parameters
): Effect.fn.Return<Agent.Agent, Agent.get.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation: "Agent.get" })
  const [{ holder, standard }, wallet, agent] = yield* Effect.all([
    readToken(context),
    readWallet(context),
    readAgent(context)
  ], { concurrency: "unbounded" })

  return {
    nft: context.nft,
    holder,
    standard,
    // Anybody can create an account for a token many hold, and it answers to nobody.
    wallet: standard === "erc721" ? wallet : null,
    ...agent
  }
})

/** @internal */
export const getMany = (
  awakened: Awakened.Awakened,
  options: Agent.getMany.Parameters
): Effect.Effect<ReadonlyArray<Result.Result<Agent.Agent, Agent.get.ErrorType>>> =>
  Effect.forEach(options.nfts, (nft) => Effect.result(get(awakened, { nft })), { concurrency }).pipe(
    Effect.withSpan("Agent.getMany")
  )
