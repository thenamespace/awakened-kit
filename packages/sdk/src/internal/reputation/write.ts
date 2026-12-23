import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import {
  type Address,
  decodeFunctionData,
  encodeFunctionData,
  isAddressEqual,
  maxUint64,
  parseEventLogs,
  type TransactionReceipt
} from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as InputError from "../../InputError.ts"
import type * as Plan from "../../Plan.ts"
import type * as Reputation from "../../Reputation.ts"
import type * as Write from "../../Write.ts"
import { reputationAbi } from "../abis.ts"
import { invalidArgument, requireAddress, requireHash } from "../errors/invalidArgument.ts"
import { requireAgent } from "../identity/find.ts"
import { nftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { make as makePlan } from "../plan/plan.ts"
import { requireOther } from "../trust/requireOther.ts"
import { make as makeWrite } from "../write/write.ts"
import { requireTags } from "./input.ts"
import { reputationRegistry } from "./registry.ts"

const maxDecimals = 18
const maxValue = BigInt(10) ** BigInt(38)

const requireValue = (
  { decimals = 0, value }: Reputation.give.Options,
  context: AwakenedError.Context
): Effect.Effect<{ readonly value: bigint; readonly decimals: number }, InputError.InputError> => {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > maxDecimals) {
    return Effect.fail(invalidArgument("decimals", decimals, `it is a whole number from 0 to ${maxDecimals}`, context))
  }
  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    return Effect.fail(
      invalidArgument("value", value, "it is a whole number: give 4.5 as `value: 45` with `decimals: 1`", context)
    )
  }
  const whole = BigInt(value)

  return whole > maxValue || whole < -maxValue
    ? Effect.fail(invalidArgument("value", value, "the registry takes 38 digits at most", context))
    : Effect.succeed({ value: whole, decimals })
}

const requireIndex = (index: bigint, context: AwakenedError.Context) =>
  index > BigInt(0) && index <= maxUint64
    ? Effect.void
    : Effect.fail(invalidArgument("index", index, "the registry counts from 1", context))

// The registry counts each author's feedback, so only the receipt has the number.
const indexIn = (plan: Plan.Plan, receipts: ReadonlyArray<TransactionReceipt>): bigint | null => {
  const [call] = plan.calls
  if (call === undefined) return null
  const { args, functionName } = decodeFunctionData({ abi: reputationAbi, data: call.data })
  if (functionName !== "giveFeedback") return null
  const [agentId, value, decimals, firstTag, secondTag, endpoint, fileUrl, fileHash] = args

  return parseEventLogs({
    abi: reputationAbi,
    eventName: "NewFeedback",
    args: { agentId },
    logs: Arr.flatMap(receipts, (receipt) => receipt.logs)
  }).find(({ address, args }) =>
    isAddressEqual(address, call.to) && args.value === value && args.valueDecimals === decimals
    && args.tag1 === firstTag && args.tag2 === secondTag && args.endpoint === endpoint && args.feedbackURI === fileUrl
    && args.feedbackHash === fileHash
  )?.args.feedbackIndex ?? null
}

/** @internal */
export const give = (options: Reputation.give.Options): Write.Write<Reputation.Given, Reputation.give.ErrorType> => {
  const operation = "Reputation.give"

  return makeWrite<Reputation.Given, Reputation.give.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const context = yield* nftContext(awakened, options.nft, { operation, account })
      const { nft, reader } = context
      const { decimals, value } = yield* requireValue(options, reader.context)
      const [firstTag, secondTag] = yield* requireTags(options.tags, reader.context)
      const fileHash = yield* requireHash("fileHash", options.fileHash, reader.context)
      const registry = yield* reputationRegistry(context)
      const token = yield* readToken(context)
      const from: Address | undefined = yield* sender(nft.chainId)
      if (from !== undefined) yield* requireOther(context, token, from)
      const { agentId } = yield* requireAgent(context, options.agentId)

      return makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id: "giveFeedback",
          description: `Give feedback on agent ${agentId}`,
          calls: [{
            to: registry,
            data: encodeFunctionData({
              abi: reputationAbi,
              functionName: "giveFeedback",
              args: [
                agentId,
                value,
                decimals,
                firstTag,
                secondTag,
                options.endpoint ?? "",
                options.fileUrl ?? "",
                fileHash
              ]
            }),
            value: BigInt(0)
          }]
        }]
      })
    }),
    value: () => ({ index: null }),
    confirmed: ({ plan, receipts }) => Effect.sync(() => ({ index: indexIn(plan, receipts) }))
  })
}

/** @internal */
export const revoke = (options: Reputation.revoke.Options): Write.Write<void, Reputation.revoke.ErrorType> => {
  const operation = "Reputation.revoke"

  return makeWrite<void, Reputation.revoke.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const { author, index } = options
      const context = yield* nftContext(awakened, options.nft, { operation, account })
      const { nft, reader } = context
      yield* requireIndex(index, reader.context)
      yield* requireAddress("author", author, reader.context)
      const registry = yield* reputationRegistry(context)
      // The registry counts each author's feedback from 1, so somebody else's number is one of the sender's own too.
      const from = author === undefined ? undefined : yield* sender(nft.chainId)
      if (author !== undefined && from !== undefined && !isAddressEqual(from, author)) {
        return yield* invalidArgument("author", author, `only the author can revoke it, not ${from}`, reader.context)
      }
      const { agentId } = yield* requireAgent(context, options.agentId)

      return makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id: "revokeFeedback",
          description: `Revoke feedback ${index} on agent ${agentId}`,
          calls: [{
            to: registry,
            data: encodeFunctionData({ abi: reputationAbi, functionName: "revokeFeedback", args: [agentId, index] }),
            value: BigInt(0)
          }]
        }]
      })
    }),
    value: () => undefined
  })
}

/** @internal */
export const respond = (options: Reputation.respond.Options): Write.Write<void, Reputation.respond.ErrorType> => {
  const operation = "Reputation.respond"

  return makeWrite<void, Reputation.respond.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened }) {
      const { author, index, url } = options
      const context = yield* nftContext(awakened, options.nft, { operation, account })
      const { nft, reader } = context
      yield* requireIndex(index, reader.context)
      if (url === "") return yield* invalidArgument("url", url, "the registry takes no empty response", reader.context)
      yield* requireAddress("author", author, reader.context)
      const hash = yield* requireHash("hash", options.hash, reader.context)
      const registry = yield* reputationRegistry(context)
      const { agentId } = yield* requireAgent(context, options.agentId)

      return makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id: "respondToFeedback",
          description: `Answer feedback ${index} of ${author} on agent ${agentId}`,
          calls: [{
            to: registry,
            data: encodeFunctionData({
              abi: reputationAbi,
              functionName: "appendResponse",
              args: [agentId, author, index, url, hash]
            }),
            value: BigInt(0)
          }]
        }]
      })
    }),
    value: () => undefined
  })
}
