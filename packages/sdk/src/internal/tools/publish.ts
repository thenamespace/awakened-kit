import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import { type Address, encodeFunctionData, getAddress, isAddressEqual, parseEventLogs, zeroAddress } from "viem"

import type * as InputError from "../../InputError.ts"
import type * as Plan from "../../Plan.ts"
import * as ToolError from "../../ToolError.ts"
import type * as Tools from "../../Tools.ts"
import type * as Write from "../../Write.ts"
import { toolRegistryAbi } from "../abis.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { readContract } from "../rpc/readContract.ts"
import { make as makeWrite } from "../write/write.ts"
import { complete, manifestUrl } from "./manifest.ts"
import { oneStep, requireCreator, requirePredicate } from "./plan.ts"
import { type RegistryContext, registryContext } from "./registry.ts"

const published = new WeakMap<Plan.Plan, Tools.Published>()

// The pipeline asks only for plans this module made.
const publishedBy = (plan: Plan.Plan): Tools.Published => {
  const value = published.get(plan)
  if (value === undefined) throw new Error("@awakened-fun/sdk: the plan was not made by Tools")

  return value
}

// The manifest with its creator in it, and the hash and URL the registry stores.
const prepare = Effect.fnUntraced(function*(
  { reader }: RegistryContext,
  { manifest: input, url: given }: { readonly manifest: Tools.ManifestInput; readonly url: string },
  creator: Address
): Effect.fn.Return<Omit<Tools.Published, "toolId">, InputError.InputError> {
  const named = input.creatorAddress
  if (named !== undefined && named.toLowerCase() !== creator.toLowerCase()) {
    return yield* invalidArgument("manifest.creatorAddress", named, `${creator} publishes the tool`, reader.context)
  }
  const { hash, manifest } = yield* Effect.fromResult(
    Result.mapError(
      complete(input, creator),
      (detail) => invalidArgument("manifest", input.name, detail, reader.context)
    )
  )
  const url = manifestUrl(given, manifest.endpoint)
  if (url === undefined) {
    const { origin } = new URL(manifest.endpoint)

    return yield* invalidArgument(
      "url",
      given,
      `it is ${origin}/.well-known/ai-tool/<slug>.json, with a slug of small letters, digits and hyphens`,
      reader.context
    )
  }

  return { url, hash, manifest }
})

/** @internal */
export const publish = (
  options: Tools.publish.Options
): Write.Write<Tools.Published, Tools.publish.ErrorType> => {
  const operation = "Tools.publish"

  return makeWrite<Tools.Published, Tools.publish.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const { manifest, predicate = zeroAddress } = options
      const registry = yield* registryContext(awakened, options, { operation, account })
      const { reader } = registry
      const from = (yield* sender(reader.chainId)) ?? manifest.creatorAddress
      if (from === undefined) {
        return yield* invalidArgument(
          "manifest.creatorAddress",
          from,
          "give it, or an account that publishes the tool",
          reader.context
        )
      }
      yield* requireAddress("manifest.creatorAddress", from, reader.context)
      const tool = yield* prepare(registry, options, from)
      if (options.predicate !== undefined) yield* requirePredicate(registry, "predicate", options.predicate)
      const count = yield* readContract(reader, {
        address: registry.registry,
        abi: toolRegistryAbi,
        functionName: "toolCount"
      })

      const plan = oneStep({ operation, registry }, account, {
        id: "publishTool",
        description: `Publish the tool ${tool.manifest.name}`
      }, [{
        to: registry.registry,
        data: encodeFunctionData({
          abi: toolRegistryAbi,
          functionName: "registerTool",
          args: [tool.url, tool.hash, predicate]
        })
      }])
      published.set(plan, { ...tool, toolId: count + BigInt(1) })

      return plan
    }),
    value: publishedBy,
    // Somebody else can publish first and take the ID that was guessed.
    confirmed: Effect.fnUntraced(function*({ plan, reader, receipts, value }) {
      const { registry } = yield* registryContext(reader.awakened, { chainId: plan.chainId }, { operation })
      const event = parseEventLogs({
        abi: toolRegistryAbi,
        eventName: "ToolRegistered",
        args: { creator: getAddress(value.manifest.creatorAddress) },
        logs: Arr.flatMap(receipts, (receipt) => receipt.logs)
      }).find(({ address, args }) => args.manifestHash === value.hash && isAddressEqual(address, registry))
      if (event !== undefined) return { ...value, toolId: event.args.toolId }

      return yield* new ToolError.ToolError({
        reason: new ToolError.ToolNotFound({ detail: "the transaction landed and the registry added no tool" }),
        ...reader.context,
        planId: plan.id
      })
    })
  })
}

/** @internal */
export const update = (options: Tools.update.Options): Write.Write<Tools.Published, Tools.update.ErrorType> => {
  const operation = "Tools.update"

  return makeWrite<Tools.Published, Tools.update.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const { toolId } = options
      const registry = yield* registryContext(awakened, options, { operation, account })
      const { creator } = yield* requireCreator(registry, toolId, sender)
      const tool = yield* prepare(registry, options, creator)

      const plan = oneStep({ operation, registry }, account, {
        id: "updateTool",
        description: `Change the manifest of tool ${toolId}`
      }, [{
        to: registry.registry,
        data: encodeFunctionData({
          abi: toolRegistryAbi,
          functionName: "updateToolMetadata",
          args: [toolId, tool.url, tool.hash]
        })
      }])
      published.set(plan, { ...tool, toolId })

      return plan
    }),
    value: publishedBy
  })
}

/** @internal */
export const remove = (options: Tools.remove.Options): Write.Write<void, Tools.remove.ErrorType> => {
  const operation = "Tools.remove"

  return makeWrite<void, Tools.remove.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const { toolId } = options
      const registry = yield* registryContext(awakened, options, { operation, account })
      yield* requireCreator(registry, toolId, sender)

      return oneStep({ operation, registry }, account, {
        id: "removeTool",
        description: `Remove tool ${toolId} for good`
      }, [{
        to: registry.registry,
        data: encodeFunctionData({ abi: toolRegistryAbi, functionName: "deregisterTool", args: [toolId] })
      }])
    }),
    value: () => undefined
  })
}
