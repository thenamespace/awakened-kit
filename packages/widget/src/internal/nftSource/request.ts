import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Schedule from "effect/Schedule"
import * as Schema from "effect/Schema"

import * as NftSourceError from "../../NftSourceError.ts"

const timeout = 15_000

const decodeJson = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))

const codeOf = (status: number): NftSourceError.Code =>
  status === 401 || status === 403
    ? "KEY_REJECTED"
    : status === 429
    ? "RATE_LIMITED"
    : status === 408 || status >= 500
    ? "SOURCE_UNAVAILABLE"
    : "REQUEST_REJECTED"

/**
 * One request to a provider of NFTs.
 *
 * @internal
 */
export interface Request {
  readonly source: string
  readonly chainId: number
  readonly url: string
  readonly headers?: Readonly<Record<string, string>> | undefined
  /** The provider's key, which no error may show. */
  readonly apiKey: string | undefined
}

const attempt = Effect.fnUntraced(function*(
  { apiKey, chainId, headers, source, url }: Request
): Effect.fn.Return<unknown, NftSourceError.NftSourceError> {
  const failed = (code: NftSourceError.Code, detail: string | undefined, status?: number) =>
    new NftSourceError.NftSourceError({ code, source, chainId, status, detail })
  const { ok, status, text } = yield* Effect.tryPromise({
    try: (signal) =>
      fetch(url, {
        headers: { accept: "application/json", ...headers },
        // Another server must not get the key. `error` would say so more plainly, and Cloudflare Workers refuse it.
        redirect: apiKey === undefined ? "follow" : "manual",
        signal
        // The signal cancels the body too, so it is read here.
      }).then(async (response) => ({ ok: response.ok, status: response.status, text: await response.text() })),
    // Without the cause: `fetch` can name the URL in its error, and Alchemy's has the key in it.
    catch: () => failed("SOURCE_UNAVAILABLE", "the request failed")
  }).pipe(
    Effect.timeoutOrElse({
      duration: timeout,
      orElse: () => Effect.fail(failed("SOURCE_UNAVAILABLE", `no answer within ${timeout} ms`))
    })
  )
  if (!ok) {
    const words = text.trim().slice(0, 200)
    const detail = words === "" || words.startsWith("<") ? undefined : words

    return yield* failed(codeOf(status), apiKey === undefined ? detail : detail?.replaceAll(apiKey, "<key>"), status)
  }

  return yield* Effect.fromResult(
    Result.mapError(decodeJson(text), () => failed("RESPONSE_INVALID", "it is not JSON", status))
  )
})

/**
 * Sends one request and decodes the answer. What can work a moment later is sent twice more, after 250 and 500 milliseconds.
 *
 * @internal
 */
export const send = Effect.fnUntraced(function*<A>(
  request: Request,
  decode: (body: unknown) => Result.Result<A, Schema.SchemaError>
): Effect.fn.Return<A, NftSourceError.NftSourceError> {
  const body = yield* attempt(request).pipe(
    Effect.retry({ schedule: Schedule.exponential(250), times: 2, while: ({ isRetryable }) => isRetryable })
  )

  return yield* Effect.fromResult(
    Result.mapError(decode(body), ({ message }) =>
      new NftSourceError.NftSourceError({
        code: "RESPONSE_INVALID",
        source: request.source,
        chainId: request.chainId,
        detail: message
      }))
  )
})
