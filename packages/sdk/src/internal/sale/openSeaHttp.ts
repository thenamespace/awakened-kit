import * as Arr from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"

import type * as OpenSea from "../../OpenSea.ts"
import { backOff, delayOf } from "../http/retry.ts"

/**
 * A request to OpenSea that failed.
 *
 * @internal
 */
export class RequestFailure extends Data.TaggedError("RequestFailure")<{
  readonly status?: number | undefined
  readonly detail?: string | undefined
  readonly cause?: unknown
  /** Whether OpenSea says that there is no such thing. A wrong `url` answers 404 too, and does not say so. */
  readonly isNotFound?: boolean | undefined
  /** Milliseconds to wait before sending it again, `-1` to back off, and `undefined` when that is no use. */
  readonly delay?: number | undefined
}> {}

/**
 * How OpenSea is reached.
 *
 * @internal
 */
export interface HttpConfig {
  readonly apiKey: string | undefined
  readonly baseUrl: string
  readonly headers: OpenSea.Options["headers"]
  readonly fetch: typeof globalThis.fetch
  readonly timeout: number
  readonly retryCount: number
}

/**
 * One request to OpenSea.
 *
 * @internal
 */
export interface HttpRequest {
  readonly path: string
  /** Sent as JSON, in a `POST`. */
  readonly body?: unknown
  /** Set when it changes something, so sending it twice could do it twice. */
  readonly isOnce?: true | undefined
}

const decodeJson = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))
const decodeRefusal = Schema.decodeUnknownOption(
  Schema.Struct({ errors: Schema.Array(Schema.String), codes: Schema.optional(Schema.Array(Schema.String)) })
)

const attempt = Effect.fnUntraced(function*(
  { apiKey, baseUrl, fetch, headers, timeout }: HttpConfig,
  { body, path }: HttpRequest
): Effect.fn.Return<unknown, RequestFailure> {
  // `fetch` would fail with the key in its words.
  if (apiKey !== undefined && !/^[\x21-\x7e]+$/u.test(apiKey)) {
    return yield* new RequestFailure({ detail: "the API key has a character that a header cannot have" })
  }

  const { response, text } = yield* Effect.tryPromise({
    try: (signal) =>
      fetch(`${baseUrl}${path}`, {
        headers: {
          accept: "application/json",
          ...(apiKey === undefined ? {} : { "x-api-key": apiKey }),
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...headers
        },
        signal,
        // Another server must not get the key and the seller's signature.
        redirect: "manual",
        ...(body === undefined ? {} : {
          method: "POST",
          // OpenSea writes large numbers as text.
          body: JSON.stringify(body, (_, value) => typeof value === "bigint" ? `${value}` : value)
        })
        // The signal cancels the body too, so it is read here: an interrupted request stops downloading.
      }).then((response) => response.text().then((text) => ({ response, text }))),
    catch: (cause) => new RequestFailure({ detail: "the request failed", cause, delay: -1 })
  }).pipe(
    Effect.timeoutOrElse({
      duration: timeout,
      orElse: () => Effect.fail(new RequestFailure({ detail: `no answer within ${timeout} ms`, delay: -1 }))
    })
  )
  const { ok, status } = response
  const json = decodeJson(text)
  if (ok && Result.isSuccess(json)) return json.success
  if (ok) return yield* new RequestFailure({ status, detail: "its answer is not JSON" })

  const refusal = Option.getOrUndefined(decodeRefusal(Result.getOrUndefined(json)))

  return yield* new RequestFailure({
    status,
    detail: refusal === undefined ? undefined : Arr.join(refusal.errors, "; "),
    isNotFound: refusal?.codes?.includes("NOT_FOUND"),
    delay: yield* delayOf(response)
  })
})

/**
 * Sends one request to OpenSea and decodes its answer.
 *
 * **Details**
 *
 * It sends a request again after `408`, `429`, `502` to `504`, a timeout and a network failure, up to `retryCount` times, and
 * waits as long as `Retry-After` says. A request that is `isOnce` is never sent again.
 *
 * @internal
 */
export const send = Effect.fnUntraced(function*<A>(
  config: HttpConfig,
  request: HttpRequest,
  decode: (body: unknown) => Result.Result<A, Schema.SchemaError>
): Effect.fn.Return<A, RequestFailure> {
  for (let retry = 0;; retry++) {
    const answer = yield* Effect.result(attempt(config, request))
    if (Result.isSuccess(answer)) {
      return yield* Effect.fromResult(Result.mapError(
        decode(answer.success),
        (cause) => new RequestFailure({ detail: "its answer has the wrong shape", cause })
      ))
    }

    const { delay } = answer.failure
    if (request.isOnce === true || delay === undefined || retry >= config.retryCount) return yield* answer.failure
    yield* backOff(delay, retry)
  }
})
