import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as Endpoints from "../../Endpoints.ts"
import { loadFile } from "../agentFile/load.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { findAgent, readFileUrl } from "../identity/find.ts"
import { ensContext, isConfirmed, readText } from "../name/ens.ts"
import { ensNameOf } from "../name/get.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { contextKey, endpointKey, inFile, isEndpointUrl, merge } from "./endpoints.ts"

// What a name publishes (ENSIP-26). A name that does not confirm the agent is somebody else's, and says nothing about it.
const onName = Effect.fnUntraced(function*(
  context: NftContext,
  agentId: bigint,
  name: string | null
): Effect.fn.Return<{ readonly endpoints: Endpoints.Endpoints; readonly context: string | null }, ReadError> {
  const nothing = { endpoints: {}, context: null }
  if (name === null) return nothing

  const ens = yield* Effect.fromResult(ensContext(context))
  const urlOf = (kind: Endpoints.Kind) =>
    Effect.map(
      readText(ens, name, endpointKey(kind)),
      (url) => url === null || !isEndpointUrl(url) ? undefined : url
    )
  // All at once, though they only count when the name confirms the agent: a name's gateway is slow.
  const [isAgent, records] = yield* Effect.all([
    isConfirmed(context, agentId, name),
    Effect.result(Effect.all({
      mcp: urlOf("mcp"),
      a2a: urlOf("a2a"),
      web: urlOf("web"),
      text: readText(ens, name, contextKey)
    }, { concurrency: "unbounded" }))
  ], { concurrency: "unbounded" })
  if (!isAgent) return nothing

  const { text, ...endpoints } = yield* Effect.fromResult(records)

  return { endpoints, context: text }
})

/** @internal */
export const get = Effect.fn("Endpoints.get")(function*(
  awakened: Awakened.Awakened,
  options: Endpoints.get.Parameters
): Effect.fn.Return<Endpoints.Published | null, Endpoints.get.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation: "Endpoints.get" })
  const where = context.reader.context
  const agent = yield* findAgent(context, options.agentId)
  if (agent === undefined) return null

  const fileUrl = yield* readFileUrl(context, agent.agentId)
  const file = fileUrl.trim() === "" ? {} : yield* loadFile(awakened, fileUrl, where)
  const named = yield* onName(context, agent.agentId, yield* ensNameOf(file, where))

  return { endpoints: merge(inFile(file), named.endpoints), context: named.context }
})
