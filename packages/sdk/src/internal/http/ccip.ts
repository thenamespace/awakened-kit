import * as Predicate from "effect/Predicate"
import { type CcipRequestParameters, type Hex, HttpRequestError, isHex } from "viem"

import type * as Awakened from "../../Awakened.ts"
import { readBytes } from "./load.ts"

// The answer goes into the data of a call, and a node takes no more than this.
const maxBytes = 1_048_576
const timeout = 10_000

const dataIn = (text: string): unknown => {
  try {
    const json: unknown = JSON.parse(text)

    return Predicate.hasProperty(json, "data") ? json.data : undefined
  } catch {
    // The standard also takes the data alone.
    return text
  }
}

// A plain function, because viem calls it for a promise, and effects here would put their runtime into every client.
const askOne = async (
  { fetch }: Pick<Awakened.Awakened.Config, "fetch">,
  template: string,
  { data, requestOptions, sender }: CcipRequestParameters
): Promise<Hex> => {
  const url = template.replace("{sender}", sender.toLowerCase()).replace("{data}", data)
  const failed = (details: string, status?: number) => new HttpRequestError({ url, details, status })
  if (!/^https:/iu.test(url)) throw failed("a gateway has to be an https: URL")

  const signals = [AbortSignal.timeout(timeout), ...(requestOptions?.signal ? [requestOptions.signal] : [])]
  const response = await fetch(url, {
    signal: AbortSignal.any(signals),
    // A browser asks the gateway's permission first for a `content-type`, so a request without a body has none.
    ...(template.includes("{data}") ? {} : {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data, sender })
    })
  })
  if (!response.ok) throw failed("the gateway refused", response.status)
  const bytes = await readBytes(response, maxBytes)
  if (bytes === undefined) throw failed("the gateway's answer is larger than 1 MB")

  const answer = dataIn(new TextDecoder().decode(bytes))
  if (isHex(answer)) return answer
  throw failed("the gateway's answer has no hexadecimal data")
}

/**
 * Asks the gateways a contract names for data it keeps offchain (ERC-3668), as an ENS name can. Whoever controls the name
 * chooses their URLs, so they load like an agent's file does: through the app's `fetch`, over `https:` and up to a size.
 * viem's own request would go around all of that.
 *
 * @internal
 */
export const ccipRequest =
  (config: Pick<Awakened.Awakened.Config, "fetch">) => async (request: CcipRequestParameters): Promise<Hex> => {
    let failure: unknown = new HttpRequestError({ url: "", details: "the contract names no gateway" })
    for (const template of request.urls) {
      request.requestOptions?.signal?.throwIfAborted()
      try {
        return await askOne(config, template, request)
      } catch (cause) {
        failure = cause instanceof HttpRequestError ? cause : new HttpRequestError({
          url: template,
          details: "the gateway did not answer",
          ...(cause instanceof Error ? { cause } : {})
        })
      }
    }

    throw failure
  }
