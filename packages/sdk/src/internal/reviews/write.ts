import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import {
  type Address,
  decodeFunctionData,
  encodeFunctionData,
  type Hex,
  isAddressEqual,
  isHash,
  parseEventLogs,
  type TransactionReceipt,
  zeroHash
} from "viem"

import type * as InputError from "../../InputError.ts"
import type * as Plan from "../../Plan.ts"
import type * as Reviews from "../../Reviews.ts"
import type * as Write from "../../Write.ts"
import { adapterAbi, attestationAbi } from "../abis.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { findAgent } from "../identity/find.ts"
import { nftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { make as makePlan } from "../plan/plan.ts"
import { requireOther } from "../trust/requireOther.ts"
import { make as makeWrite } from "../write/write.ts"
import { type Content, encode, maxRating, typeIds } from "./content.ts"
import { reviewedUbid } from "./read.ts"

const problemWith = (operation: string, content: Content): InputError.InputError | undefined => {
  if (content.type === "star") return undefined
  if (content.type === "comment") {
    return content.text.trim() === "" ? invalidArgument("text", content.text, "it is empty", { operation }) : undefined
  }
  if (!Number.isInteger(content.rating) || content.rating < 0 || content.rating > maxRating) {
    return invalidArgument("rating", content.rating, `it is a whole number from 0 to ${maxRating}`, { operation })
  }

  return content.type === "transaction" && !isHash(content.reference ?? "")
    ? invalidArgument("reference", content.reference, "it is the hash of a transaction", { operation })
    : undefined
}

// The adapter gives each attestation an ID made of its block, so only the receipt has it.
const idIn = (plan: Plan.Plan, receipts: ReadonlyArray<TransactionReceipt>): Hex | null => {
  const [call] = plan.calls
  if (call === undefined) return null
  const { args, functionName } = decodeFunctionData({ abi: adapterAbi, data: call.data })
  if (functionName !== "attest") return null
  const [attestationType, ubid, , data] = args

  return parseEventLogs({
    abi: attestationAbi,
    eventName: "Attested",
    args: { attestationType, ubid },
    logs: Arr.flatMap(receipts, (receipt) => receipt.logs)
  }).find((log) => log.args.data === data && isAddressEqual(log.address, call.to))?.args.attestationId ?? null
}

const attest = (
  options: Reviews.star.Options,
  { content, id, operation, verb }: {
    readonly operation: string
    readonly id: string
    readonly verb: string
    readonly content: Content
  }
): Write.Write<Reviews.Reviewed, Reviews.star.ErrorType> =>
  makeWrite<Reviews.Reviewed, Reviews.star.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const problem = problemWith(operation, content)
      if (problem !== undefined) return yield* problem

      const context = yield* nftContext(awakened, options.nft, { operation, account })
      const { contracts, nft } = context
      const token = yield* readToken(context)
      const from: Address | undefined = yield* sender(nft.chainId)
      // The holder may answer with a comment, and take back a star it gave before it held the NFT.
      const isRating = content.type !== "comment" && !(content.type === "star" && !content.isStarred)
      if (from !== undefined && isRating) yield* requireOther(context, token, from)
      const agent = token.standard === "erc721" ? undefined : yield* findAgent(context, undefined)

      return makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id,
          description: `${verb} the agent of ${nft.address} #${nft.tokenId}`,
          calls: [{
            to: contracts.adapter,
            data: encodeFunctionData({
              abi: adapterAbi,
              functionName: "attest",
              args: [
                typeIds[content.type],
                reviewedUbid(context, token, agent),
                // The adapter's authors ask for the reviewed transaction here too.
                content.type === "transaction" ? content.reference ?? zeroHash : zeroHash,
                encode(content)
              ]
            }),
            value: BigInt(0)
          }]
        }]
      })
    }),
    value: () => ({ id: null }),
    confirmed: ({ plan, receipts }) => Effect.sync(() => ({ id: idIn(plan, receipts) }))
  })

/** @internal */
export const star = (options: Reviews.star.Options) =>
  attest(options, {
    operation: "Reviews.star",
    id: "star",
    verb: "Star",
    content: { type: "star", isStarred: true }
  })

/** @internal */
export const unstar = (options: Reviews.star.Options) =>
  attest(options, {
    operation: "Reviews.unstar",
    id: "unstar",
    verb: "Take back the star of",
    content: { type: "star", isStarred: false }
  })

/** @internal */
export const rate = (options: Reviews.rate.Options) =>
  attest(options, {
    operation: "Reviews.rate",
    id: "rate",
    verb: "Rate",
    content: { type: "rating", rating: options.rating, text: options.text ?? null }
  })

/** @internal */
export const comment = (options: Reviews.comment.Options) =>
  attest(options, {
    operation: "Reviews.comment",
    id: "comment",
    verb: "Comment on",
    content: { type: "comment", text: options.text }
  })

/** @internal */
export const rateTransaction = (options: Reviews.rateTransaction.Options) =>
  attest(options, {
    operation: "Reviews.rateTransaction",
    id: "rateTransaction",
    verb: "Rate a transaction with",
    content: {
      type: "transaction",
      rating: options.rating,
      reference: options.reference,
      text: options.text ?? null
    }
  })

/** @internal */
export const revoke = (options: Reviews.revoke.Options): Write.Write<void, Reviews.revoke.ErrorType> => {
  const operation = "Reviews.revoke"

  return makeWrite<void, Reviews.revoke.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const { author, id } = options
      if (!isHash(id)) return yield* invalidArgument("id", id, "it is the ID of a review", { operation })

      const { contracts, nft, reader } = yield* nftContext(awakened, options.nft, { operation, account })
      yield* requireAddress("author", author, reader.context)
      // The adapter takes a revoke from anybody, and it counts for the author's only.
      const from = author === undefined ? undefined : yield* sender(nft.chainId)
      if (author !== undefined && from !== undefined && !isAddressEqual(from, author)) {
        return yield* invalidArgument("author", author, `only the author can revoke it, not ${from}`, { operation })
      }

      return makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id: "revokeReview",
          description: `Revoke review ${id}`,
          calls: [{
            to: contracts.adapter,
            data: encodeFunctionData({ abi: adapterAbi, functionName: "revoke", args: [id] }),
            value: BigInt(0)
          }]
        }]
      })
    }),
    value: () => undefined
  })
}
