import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"

import type * as AgentError from "../../AgentError.ts"
import type * as AgentFile from "../../AgentFile.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as Endpoints from "../../Endpoints.ts"
import { agentRegistryOf } from "../agentFile/agentFile.ts"
import { loadFile } from "../agentFile/load.ts"
import { invalidArgument } from "../errors/invalidArgument.ts"
import { readFileUrl, requireAgent } from "../identity/find.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { isEndpointUrl } from "./endpoints.ts"

/**
 * Whether a file names the agent as one it belongs to.
 *
 * @internal
 */
export const namesAgent = (
  { contracts, nft }: NftContext,
  agentId: bigint,
  { registrations = [] }: AgentFile.AgentFile
): boolean => {
  const registry = agentRegistryOf(nft.chainId, contracts.identityRegistry).toLowerCase()

  return Arr.some(
    registrations,
    (registration) =>
      `${registration.agentId}` === `${agentId}` && registration.agentRegistry.toLowerCase() === registry
  )
}

/**
 * Whether the domain of `url` names the agent: `null` when it says nothing about agents.
 *
 * @internal
 */
export const domainNames = Effect.fnUntraced(function*(
  context: NftContext,
  agentId: bigint,
  { fileUrl, url }: { readonly url: string; readonly fileUrl: string }
): Effect.fn.Return<boolean | null, AgentError.AgentError> {
  const { host } = new URL(url)
  // The standard takes the domain that serves the agent's own file for proven.
  if (isEndpointUrl(fileUrl) && new URL(fileUrl).host === host) return true

  const { awakened, context: where } = context.reader
  const said = yield* loadFile(awakened, `https://${host}/.well-known/agent-registration.json`, where).pipe(
    Effect.catchReasons("AgentError", {
      // A page for people, which many servers answer instead of a 404.
      FileInvalid: () => Effect.succeed(null),
      FileUnavailable: ({ status = 0 }, error) =>
        status >= 400 && status < 500 ? Effect.succeed(null) : Effect.fail(error)
    })
  )

  return said?.registrations === undefined ? null : namesAgent(context, agentId, said)
})

/** @internal */
export const check = Effect.fn("Endpoints.check")(function*(
  awakened: Awakened.Awakened,
  options: Endpoints.check.Parameters
): Effect.fn.Return<boolean | null, Endpoints.check.ErrorType> {
  const { url } = options
  const context = yield* nftContext(awakened, options.nft, { operation: "Endpoints.check" })
  if (!isEndpointUrl(url)) return yield* invalidArgument("url", url, "it is no https: URL", context.reader.context)

  const { agentId } = yield* requireAgent(context, options.agentId)

  return yield* domainNames(context, agentId, { url, fileUrl: yield* readFileUrl(context, agentId) })
})
