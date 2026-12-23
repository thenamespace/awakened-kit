import * as Effect from "effect/Effect"
import * as Base64 from "effect/encoding/Base64"
import * as Result from "effect/Result"

import * as AgentError from "../../AgentError.ts"
import type * as AgentFile from "../../AgentFile.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import { adapterAbi } from "../abis.ts"
import { findAgent } from "../identity/find.ts"
import { nftContext } from "../nft/reader.ts"
import { readContract } from "../rpc/readContract.ts"
import { parse } from "./agentFile.ts"

// Files in use are below 10 KB. The limits keep a hostile one from filling memory or holding a page.
const maxBytes = 262_144
const timeout = 10_000

// A CIDv0 (`Qm…`, 46 characters) or a base32 CIDv1 (`bafy…`) without a scheme.
const bareCid = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{58,})(\/.*)?$/u

// The URL a file is fetched from, or `undefined` for one the SDK does not load.
const toHttpsUrl = (url: string, gateways: Awakened.Awakened.Config["gateways"]): string | undefined => {
  if (/^https:/iu.test(url)) return url

  const ipfs = /^ipfs:\/\/(?:ipfs\/)?(.+)$/iu.exec(url)
  if (ipfs !== null) return `${gateways.ipfs}/ipfs/${ipfs[1]}`

  const ipns = /^ipns:\/\/(?:ipns\/)?(.+)$/iu.exec(url)
  if (ipns !== null) return `${gateways.ipfs}/ipns/${ipns[1]}`

  const arweave = /^ar:\/\/(.+)$/iu.exec(url)
  if (arweave !== null) return `${gateways.arweave}/${arweave[1]}`

  return bareCid.test(url) ? `${gateways.ipfs}/ipfs/${url}` : undefined
}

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

// Stops at the limit, whatever length the server announced.
const readText = async (response: Response): Promise<string | undefined> => {
  if (response.body === null) return ""

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let text = ""
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()

    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()

      return undefined
    }
    text += decoder.decode(value, { stream: true })
  }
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

  const { response, text } = yield* Effect.tryPromise({
    // The signal cancels the body too, so it is read here.
    try: (signal) =>
      config.fetch(location, { headers: { accept: "application/json" }, signal }).then(async (response) => ({
        response,
        text: response.ok ? await readText(response) : ""
      })),
    catch: (cause) => failed(new AgentError.FileUnavailable({ url, cause }))
  }).pipe(
    Effect.timeoutOrElse({
      duration: timeout,
      orElse: () => Effect.fail(failed(new AgentError.FileUnavailable({ url, detail: "no answer within 10 seconds" })))
    })
  )
  if (!response.ok) return yield* failed(new AgentError.FileUnavailable({ url, status: response.status }))
  if (text === undefined) return yield* invalid("it is larger than 256 KB")

  return yield* checked(text)
})

/** @internal */
export const get = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  options: AgentFile.get.Parameters
): Effect.fn.Return<AgentFile.AgentFile | null, AwakenedError.AwakenedError> {
  const context = yield* Effect.fromResult(nftContext(awakened, options.nft, { operation: "AgentFile.get" }))
  const { contracts, reader } = context
  const agent = yield* findAgent(context, options.agentId)
  if (agent === undefined) return null

  const fileUrl = yield* readContract(reader, {
    address: contracts.adapter,
    abi: adapterAbi,
    functionName: "tokenURI",
    args: [agent.agentId]
  })

  return fileUrl.trim() === "" ? null : yield* loadFile(awakened, fileUrl, reader.context)
})
