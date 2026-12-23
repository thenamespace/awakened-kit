import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"

import type * as Verification from "../../Verification.ts"
import { domainNames } from "../endpoints/check.ts"
import { inFile } from "../endpoints/endpoints.ts"
import type { ReadError } from "../errors/fromViem.ts"
import type { NftContext } from "../nft/reader.ts"
import { check, passed, skipped, warning } from "./check.ts"
import type { FileRead } from "./identity.ts"

/**
 * Whether the domains the agent's file says it can be reached at name the agent too.
 *
 * @internal
 */
export const endpointCheck = (
  context: NftContext,
  agentId: bigint,
  fileUrl: Effect.Effect<string, ReadError>,
  file: FileRead
): Effect.Effect<Verification.Check> =>
  check(
    "endpoint.domain",
    Effect.gen(function*() {
      const urls = Arr.dedupe(
        Object.values(inFile((yield* file) ?? {})).map((url: string) => new URL(url).origin)
      )
      if (urls.length === 0) return skipped("The agent's file has no address to reach it at.")

      const own = yield* fileUrl
      const answers = yield* Effect.forEach(
        urls,
        (url) => Effect.map(domainNames(context, agentId, { url, fileUrl: own }), (names) => ({ url, names })),
        { concurrency: "unbounded" }
      )
      const others = answers.filter(({ names }) => names === false).map(({ url }) => url)
      if (others.length > 0) return warning(`${Arr.join(others, ", ")} names other agents, and not this one.`)

      const silent = answers.filter(({ names }) => names === null).map(({ url }) => url)

      return silent.length === 0
        ? passed("Every domain the agent can be reached at names it.")
        : skipped(`${Arr.join(silent, ", ")} does not say which agents it has.`)
    }).pipe(
      Effect.catchReason(
        "AgentError",
        "FileInvalid",
        () => Effect.succeed(skipped("The agent's file is not readable."))
      )
    )
  )
