import * as Effect from "effect/Effect"
import * as Result from "effect/Result"

import type * as Agent from "../../Agent.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Identity from "../../Identity.ts"
import { readIdentity } from "../identity/get.ts"
import { nameInFile } from "../name/get.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { isWalletCreated, walletAddress } from "../nftWallet/address.ts"
import { readPaymentAddress } from "../payments/get.ts"

// Each NFT is a few requests of its own, and an RPC refuses too many at once.
const concurrency = 10

const readWallet = Effect.fnUntraced(function*(context: NftContext) {
  const address = yield* walletAddress(context, { nft: context.nft })

  return { address, isCreated: yield* isWalletCreated(context, address) }
})

// The file and ENS are other people's servers. One that is down must not hide the agent.
const readName = Effect.fnUntraced(function*(context: NftContext, identity: Identity.Identity) {
  const found = yield* Effect.result(nameInFile(context, identity.agentId, identity.fileUrl))
  if (Result.isFailure(found)) return { name: null, nameError: found.failure }

  return { name: found.success?.isConfirmed === true ? found.success.name : null, nameError: null }
})

/** @internal */
export const get = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  options: Agent.get.Parameters
): Effect.fn.Return<Agent.Agent, AwakenedError.AwakenedError> {
  const context = yield* Effect.fromResult(nftContext(awakened, options.nft, { operation: "Agent.get" }))
  const [{ holder, standard }, wallet, identity] = yield* Effect.all([
    readToken(context),
    readWallet(context),
    readIdentity(context)
  ], { concurrency: "unbounded" })
  const [paymentAddress, name] = identity === null
    ? [null, { name: null, nameError: null }]
    : yield* Effect.all([
      readPaymentAddress(context, identity.agentId),
      readName(context, identity)
    ], { concurrency: "unbounded" })

  return {
    nft: context.nft,
    holder,
    standard,
    identity,
    // Anybody can create an account for a token many hold, and it answers to nobody.
    wallet: standard === "erc721" ? wallet : null,
    paymentAddress,
    ...name
  }
})

/** @internal */
export const getMany = (
  awakened: Awakened.Awakened,
  options: Agent.getMany.Parameters
): Effect.Effect<ReadonlyArray<Agent.Agent | AwakenedError.AwakenedError>> =>
  Effect.forEach(options.nfts, (nft) => Effect.map(Effect.result(get(awakened, { nft })), Result.merge), {
    concurrency
  })
