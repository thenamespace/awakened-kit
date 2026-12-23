import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import { isHex } from "viem"

import type * as Awakened from "../../Awakened.ts"
import * as ToolError from "../../ToolError.ts"
import type * as Tools from "../../Tools.ts"
import { toolRegistryAbi } from "../abis.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { loadBytes } from "../http/load.ts"
import { readContract } from "../rpc/readContract.ts"
import { manifestUrl, parse } from "./manifest.ts"
import { orNotFound, readAccess, readConfig, registryContext, requireToolId } from "./registry.ts"

// The most ERC-8257 lets a reader take.
const maxBytes = 1_048_576

/** @internal */
export const get = Effect.fn("Tools.get")(function*(
  awakened: Awakened.Awakened,
  options: Tools.get.Parameters
): Effect.fn.Return<Tools.Tool, Tools.get.ErrorType> {
  const { toolId } = options
  const context = yield* registryContext(awakened, options, { operation: "Tools.get" })
  const { reader } = context
  const { creator, hash, predicate, url } = yield* readConfig(context, toolId)
  const failed = (reason: ToolError.Reason) => new ToolError.ToolError({ reason, ...reader.context })
  const unverified = (check: Tools.Check, detail?: string) =>
    failed(new ToolError.ManifestNotVerified({ url, check, detail }))

  // Asks no server for a URL that would not count.
  const location = manifestUrl(url, url)
  if (location === undefined) return yield* unverified("url")

  const [bytes, access] = yield* Effect.all([
    loadBytes(awakened, location, { maxBytes, accept: "application/json", noRedirect: true }).pipe(
      Effect.mapError(({ cause, detail, isTooLarge, status }) =>
        isTooLarge === true
          ? unverified("manifest", detail)
          : failed(new ToolError.ManifestUnavailable({ url, status, detail, cause }))
      )
    ),
    readAccess(context, toolId, predicate)
  ], { concurrency: "unbounded" })
  const { hash: servedHash, manifest } = yield* Effect.fromResult(
    Result.mapError(parse(bytes), (detail) => unverified("manifest", detail))
  )
  if (manifestUrl(url, manifest.endpoint) === undefined) {
    return yield* unverified("url", `the tool itself is at ${manifest.endpoint}`)
  }
  if (servedHash !== hash) return yield* unverified("hash")
  if (manifest.creatorAddress !== creator.toLowerCase()) {
    return yield* unverified("creator", `${manifest.creatorAddress}, and ${creator} published it`)
  }

  return { chainId: reader.chainId, toolId, creator, url, hash, access, manifest }
})

/** @internal */
export const canUse = Effect.fn("Tools.canUse")(function*(
  awakened: Awakened.Awakened,
  options: Tools.canUse.Parameters
): Effect.fn.Return<Tools.Permission, Tools.canUse.ErrorType> {
  const { account, data = "0x", toolId } = options
  const context = yield* registryContext(awakened, options, { operation: "Tools.canUse" })
  const { reader, registry } = context
  yield* requireToolId(context, toolId)
  yield* requireAddress("account", account, reader.context)
  if (!isHex(data)) return yield* invalidArgument("data", data, "it is no hex", reader.context)

  const [isAnswered, isGranted] = yield* orNotFound(
    context,
    toolId,
    readContract(reader, {
      address: registry,
      abi: toolRegistryAbi,
      functionName: "tryHasAccess",
      args: [toolId, account, data]
    })
  )

  return isAnswered ? isGranted ? "yes" : "no" : "unknown"
})
