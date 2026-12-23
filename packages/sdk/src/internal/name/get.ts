import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Result from "effect/Result"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as EffectName from "../../effect/Name.ts"
import type * as Name from "../../Name.ts"
import type * as Nft from "../../Nft.ts"
import { loadFile } from "../agentFile/load.ts"
import { findAgent, readFileUrl } from "../identity/find.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { isConfirmed } from "./ens.ts"
import { askIssuer, isName } from "./issuer.ts"
import { checkName } from "./label.ts"

/**
 * The name the agent's file says it has, and whether the name says so too. A file names it as a service, and one that is
 * no ENS name counts as none.
 *
 * @internal
 */
export const nameInFile = Effect.fnUntraced(function*(
  context: NftContext,
  agentId: bigint,
  fileUrl: string
): Effect.fn.Return<Name.Name | null, AwakenedError.AwakenedError> {
  const { awakened, context: where } = context.reader
  if (fileUrl.trim() === "") return null

  const { services = [] } = yield* loadFile(awakened, fileUrl, where)
  const service = Arr.findFirst(services, (service) => service.name.toUpperCase() === "ENS")
  if (Option.isNone(service)) return null

  const name = yield* Effect.result(checkName(service.value.endpoint, where))

  return Result.isFailure(name)
    ? null
    : { name: name.success, isConfirmed: yield* isConfirmed(context, agentId, name.success) }
})

/** @internal */
export const get = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  options: {
    readonly nft: Nft.Nft
    readonly agentId?: bigint | undefined
    readonly issuer?: EffectName.Issuer | undefined
  }
): Effect.fn.Return<Name.Name | null, AwakenedError.AwakenedError> {
  const context = yield* Effect.fromResult(nftContext(awakened, options.nft, { operation: "Name.get" }))
  const { nft, reader } = context
  const { issuer } = options
  const agent = yield* findAgent(context, options.agentId)
  if (issuer === undefined) {
    if (agent === undefined) return null

    return yield* nameInFile(context, agent.agentId, yield* readFileUrl(context, agent.agentId))
  }

  const name = yield* askIssuer("find", issuer.find(nft), (answer) => answer === null || isName(answer), reader.context)
  if (name === null) return null

  return { name, isConfirmed: agent === undefined ? false : yield* isConfirmed(context, agent.agentId, name) }
})
