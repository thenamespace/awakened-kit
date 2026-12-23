import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Result from "effect/Result"

import type * as AgentError from "../../AgentError.ts"
import type * as AgentFile from "../../AgentFile.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as EffectName from "../../effect/Name.ts"
import type * as Name from "../../Name.ts"
import type * as Nft from "../../Nft.ts"
import { loadFile } from "../agentFile/load.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { findAgent, readFileUrl } from "../identity/find.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { isConfirmed } from "./ens.ts"
import { askIssuer, isName } from "./issuer.ts"
import { checkName } from "./label.ts"

/**
 * The ENS name an agent's file says it has, or `null`. A file names it as a service, and one that is no ENS name counts as
 * none.
 *
 * @internal
 */
export const ensNameOf = Effect.fnUntraced(function*(
  { services = [] }: AgentFile.AgentFile,
  context: AwakenedError.Context
): Effect.fn.Return<string | null> {
  const service = Arr.findFirst(services, (service) => service.name.toUpperCase() === "ENS")

  return Option.isNone(service)
    ? null
    : Result.getOrNull(yield* Effect.result(checkName(service.value.endpoint, context)))
})

/**
 * The name the agent's file says it has, and whether the name says so too.
 *
 * @internal
 */
export const nameInFile = Effect.fnUntraced(function*(
  context: NftContext,
  agentId: bigint,
  fileUrl: string
): Effect.fn.Return<Name.Name | null, AgentError.AgentError | ReadError> {
  const { awakened, context: where } = context.reader
  if (fileUrl.trim() === "") return null

  const name = yield* ensNameOf(yield* loadFile(awakened, fileUrl, where), where)

  return name === null ? null : { name, isConfirmed: yield* isConfirmed(context, agentId, name) }
})

/** @internal */
export const get = Effect.fn("Name.get")(function*<E>(
  awakened: Awakened.Awakened,
  options: {
    readonly nft: Nft.Nft
    readonly agentId?: bigint | undefined
    readonly issuer?: EffectName.Issuer<E> | undefined
  }
): Effect.fn.Return<Name.Name | null, E | Name.get.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation: "Name.get" })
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
