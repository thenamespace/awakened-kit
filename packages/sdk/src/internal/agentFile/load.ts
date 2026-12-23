import * as Effect from "effect/Effect"
import * as Base64 from "effect/encoding/Base64"
import * as Result from "effect/Result"

import * as AgentError from "../../AgentError.ts"
import type * as AgentFile from "../../AgentFile.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import { loadBytes, toHttpsUrl } from "../http/load.ts"
import { findAgent, readFileUrl } from "../identity/find.ts"
import { nftContext } from "../nft/reader.ts"
import { parse } from "./agentFile.ts"

// Files in use are below 10 KB.
const maxBytes = 262_144

// The text of a `data:` URL, or JSON that stands where the URL should. `fetch` would read a plain data URL wrong: it
// ends the body at a `#`, as in SVG colours.
const inlineText = (url: string): Result.Result<string, unknown> | undefined => {
  if (url.startsWith("{")) return Result.succeed(url)

  const match = /^data:([^,]*),(.*)$/isu.exec(url)
  if (match === null) return undefined

  const [, parameters = "", body = ""] = match
  if (/;base64$/iu.test(parameters)) return Base64.decodeString(body)

  // Percent-encoded, or written as it is, with a `%` of its own.
  return Result.orElse(Result.try(() => decodeURIComponent(body)), () => Result.succeed(body))
}

/**
 * Loads and checks the agent's file at `fileUrl`.
 *
 * @internal
 */
export const loadFile = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  fileUrl: string,
  context: AwakenedError.Context
): Effect.fn.Return<AgentFile.AgentFile, AgentError.AgentError> {
  const { config } = awakened
  const url = fileUrl.trim()
  const failed = (reason: AgentError.Reason) => new AgentError.AgentError({ reason, ...context })
  const invalid = (detail: string, cause?: unknown) => failed(new AgentError.FileInvalid({ url, detail, cause }))
  const checked = (text: string) =>
    Effect.fromResult(Result.mapError(parse(text), ({ reason }) => invalid(reason.detail ?? "", reason.cause)))

  const inline = inlineText(url)
  if (inline !== undefined) {
    if (fileUrl.length > maxBytes * 2) return yield* invalid("it is larger than 256 KB")
    if (Result.isFailure(inline)) return yield* invalid("its data URL is broken", inline.failure)

    return yield* checked(inline.success)
  }

  const location = toHttpsUrl(url, config.gateways)
  if (location === undefined) return yield* invalid("only https, ipfs, ar and data URLs are loaded")

  const bytes = yield* loadBytes(awakened, location, { maxBytes, accept: "application/json" }).pipe(
    Effect.mapError(({ cause, detail, isTooLarge, status }) =>
      isTooLarge === true
        ? invalid("it is larger than 256 KB")
        : failed(new AgentError.FileUnavailable({ url, status, detail, cause }))
    )
  )

  return yield* checked(new TextDecoder().decode(bytes))
})

/** @internal */
export const get = Effect.fn("AgentFile.get")(function*(
  awakened: Awakened.Awakened,
  options: AgentFile.get.Parameters
): Effect.fn.Return<AgentFile.AgentFile | null, AgentFile.get.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation: "AgentFile.get" })
  const agent = yield* findAgent(context, options.agentId)
  if (agent === undefined) return null

  const fileUrl = yield* readFileUrl(context, agent.agentId)

  return fileUrl.trim() === "" ? null : yield* loadFile(awakened, fileUrl, context.reader.context)
})
