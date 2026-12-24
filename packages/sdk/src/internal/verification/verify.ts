import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"

import type * as Agent from "../../Agent.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as Verification from "../../Verification.ts"
import { readBinding } from "../agent/confirm.ts"
import { loadFile } from "../agentFile/load.ts"
import { findAgents, readFileUrl } from "../identity/find.ts"
import { checkName } from "../name/label.ts"
import { nftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { walletAddress } from "../nftWallet/address.ts"
import { currentBlock } from "../rpc/block.ts"
import { check, failed, passed, skipped, verdictOf } from "./check.ts"
import { endpointCheck } from "./endpoint.ts"
import { fileCheck, registrationCheck, uniqueCheck } from "./identity.ts"
import { accessCheck, paymentsCheck, walletCheck } from "./money.ts"
import { nameChecks } from "./name.ts"

const others: ReadonlyArray<Verification.CheckId> = [
  "identity.unique",
  "identity.file",
  "identity.registration",
  "wallet.address",
  "wallet.access",
  "name.record",
  "name.address",
  "name.claimed",
  "payments.address",
  "endpoint.domain"
]

/** @internal */
export const verify = Effect.fn("Agent.verify")(function*(
  awakened: Awakened.Awakened,
  options: Agent.verify.Parameters
): Effect.fn.Return<Verification.Verification | null, Agent.verify.ErrorType> {
  const current = yield* nftContext(awakened, options.nft, { operation: "Agent.verify" })
  const given = options.name === undefined ? undefined : yield* checkName(options.name, current.reader.context)
  const blockNumber = yield* currentBlock(current.reader)
  const reader = { ...current.reader, blockNumber }
  const context = { ...current, reader }
  const { nft } = context
  const agents = yield* Effect.cached(findAgents(context))
  const [{ holder, standard }, agentId] = yield* Effect.all([
    readToken(context),
    options.agentId === undefined
      ? Effect.map(agents, ([newest]) => newest?.agentId)
      : Effect.succeed(options.agentId)
  ], { concurrency: "unbounded" })
  if (agentId === undefined) return null

  const answer = (checks: ReadonlyArray<Verification.Check>): Verification.Verification => ({
    verdict: verdictOf(checks),
    nft,
    agentId,
    blockNumber,
    checks
  })
  // The lookup confirmed the NFT's own agents already.
  const bound = options.agentId === undefined ? { nft } : yield* readBinding(context, agentId)
  const isBound = bound !== undefined && bound.nft.tokenId === nft.tokenId && bound.nft.address === nft.address
  const binding = yield* check(
    "identity.bound",
    Effect.succeed(
      isBound
        ? passed(`Agent ${agentId} belongs to the NFT.`)
        : failed(
          bound === undefined
            ? `Agent ${agentId} belongs to no NFT.`
            : `Agent ${agentId} belongs to ${bound.nft.address} #${bound.nft.tokenId}.`
        )
    )
  )
  if (!isBound) {
    const skip = Effect.succeed(skipped("The agent is not this NFT's."))

    return answer([binding, ...yield* Effect.forEach(others, (id) => check(id, skip))])
  }

  const fileUrl = yield* Effect.cached(readFileUrl(context, agentId))
  const file = yield* Effect.cached(
    Effect.flatMap(
      fileUrl,
      (url) => url.trim() === "" ? Effect.succeed(null) : loadFile(awakened, url, reader.context)
    )
  )
  const wallet = standard === "erc721" ? walletAddress(context, { nft }) : null

  return answer(
    Arr.prepend(
      yield* Effect.all([
        uniqueCheck(agentId, agents),
        fileCheck(file),
        registrationCheck(context, agentId, file),
        walletCheck(context, wallet),
        accessCheck(context, wallet),
        ...nameChecks(context, { agentId, given, file, wallet }),
        paymentsCheck(context, agentId, holder, wallet),
        endpointCheck(context, agentId, fileUrl, file)
      ], { concurrency: "unbounded" }),
      binding
    )
  )
})
