import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"

import * as IndexerError from "../../IndexerError.ts"

/**
 * What one REST indexer is reached with.
 *
 * @internal
 */
export interface HttpConfig {
  /** The adapter's id, for errors. */
  readonly id: string
  /** The base URL, such as `https://adapterscan.com/api`. */
  readonly baseUrl: string
  readonly headers: Readonly<Record<string, string>>
  readonly fetch: typeof globalThis.fetch
  /** Milliseconds per attempt. */
  readonly timeout: number
  readonly retryCount: number
}

/**
 * One request to a REST indexer.
 *
 * @internal
 */
export interface HttpRequest {
  /** The path below the base URL, and the route errors name, such as `/identities`. */
  readonly route: string
  readonly query: Readonly<Record<string, string>>
}

const retryableStatuses: ReadonlyArray<number> = [408, 429, 502, 503, 504]

const decodeError = Schema.decodeUnknownOption(Schema.Struct({ error: Schema.String }))
const decodeJson = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))

type Attempt =
  | { readonly _tag: "Answer"; readonly body: unknown }
  | {
    readonly _tag: "Failure"
    readonly reason: IndexerError.Reason
    /** Milliseconds to wait before retrying: `undefined` when the failure is not retryable, `-1` to back off. */
    readonly delay: number | undefined
  }

const attempt = (config: HttpConfig, request: HttpRequest) => {
  const origin = { indexer: config.id, route: request.route }
  const unavailable = (detail: string, cause?: unknown): Attempt => ({
    _tag: "Failure",
    reason: new IndexerError.IndexerUnavailable({ ...origin, detail, cause }),
    delay: -1
  })

  return Effect.tryPromise({
    try: (signal) =>
      config.fetch(`${config.baseUrl}${request.route}?${new URLSearchParams(request.query)}`, {
        headers: { accept: "application/json", ...config.headers },
        signal
        // The signal cancels the body too, so it is read here: an interrupted read stops downloading.
      }).then((response) => response.text().then((text) => ({ response, text }))),
    // Network failures (DNS, resets, CORS) and timeouts are worth retrying.
    catch: (cause) => unavailable("the request failed", cause)
  }).pipe(
    Effect.timeoutOrElse({
      duration: config.timeout,
      orElse: () => Effect.fail(unavailable(`no answer within ${config.timeout} ms`))
    }),
    Effect.flatMap(({ response, text }) =>
      Effect.map(Clock.currentTimeMillis, (now): Attempt => {
        const parsed = decodeJson(text)
        if (response.ok) {
          if (Result.isSuccess(parsed)) return { _tag: "Answer", body: parsed.success }

          return {
            _tag: "Failure",
            reason: new IndexerError.IndexerResponseInvalid({
              ...origin,
              status: response.status,
              detail: "the answer is not JSON",
              cause: parsed.failure
            }),
            delay: undefined
          }
        }

        const failed = {
          ...origin,
          status: response.status,
          detail: Option.getOrUndefined(decodeError(Result.getOrUndefined(parsed)))?.error
        }
        const reason = response.status === 429
          ? new IndexerError.IndexerRateLimited(failed)
          : response.status === 408 || response.status >= 500
          ? new IndexerError.IndexerUnavailable(failed)
          : new IndexerError.IndexerRequestRejected(failed)

        return {
          _tag: "Failure",
          reason,
          delay: retryableStatuses.includes(response.status)
            ? retryAfter(response.headers.get("retry-after"), now) ?? -1
            : undefined
        }
      })
    ),
    Effect.catch(Effect.succeed)
  )
}

// `Retry-After` as milliseconds: seconds or an HTTP date, capped at 30 seconds; `undefined` when absent or unusable.
const retryAfter = (header: string | null, now: number): number | undefined => {
  if (header === null) return undefined

  const seconds = Number(header)
  const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - now

  return Number.isFinite(delay) && delay >= 0 ? Math.min(delay, 30_000) : undefined
}

/**
 * Sends one request to a REST indexer and decodes its JSON answer.
 *
 * **Details**
 *
 * - Retries `408`, `429`, `502` to `504`, timeouts and network failures up to `retryCount` times. It waits for
 *   `Retry-After` when the answer has one, and backs off from 250 ms, doubling, otherwise.
 * - An answer of another shape fails with `IndexerResponseInvalid`: it never reads as "nothing found".
 *
 * @internal
 */
export const get = Effect.fnUntraced(function*<A>(
  config: HttpConfig,
  request: HttpRequest,
  decode: (body: unknown) => Result.Result<A, Schema.SchemaError>
): Effect.fn.Return<A, IndexerError.IndexerError> {
  for (let retry = 0;; retry++) {
    const result = yield* attempt(config, request)
    if (result._tag === "Answer") {
      const decoded = decode(result.body)
      if (Result.isSuccess(decoded)) return decoded.success

      return yield* new IndexerError.IndexerError({
        reason: new IndexerError.IndexerResponseInvalid({
          indexer: config.id,
          route: request.route,
          detail: decoded.failure.message,
          cause: decoded.failure
        })
      })
    }
    if (result.delay === undefined || retry >= config.retryCount) {
      return yield* new IndexerError.IndexerError({ reason: result.reason })
    }

    yield* Effect.sleep(result.delay >= 0 ? result.delay : 250 * 2 ** retry)
  }
})
