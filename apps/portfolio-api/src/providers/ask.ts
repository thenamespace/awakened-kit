import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import type * as Schema from "effect/Schema"

import { UpstreamFailed } from "../api/problems.ts"

const timeout = "10 seconds"

/**
 * Sends one request to a provider and checks the answer. Alchemy's URLs have the key in them, and an HTTP error names its URL, so what is
 * logged is only the kind of failure.
 */
export const ask = Effect.fnUntraced(function*<A, I>(
  service: UpstreamFailed["service"],
  request: HttpClientRequest.HttpClientRequest,
  schema: Schema.ConstraintCodec<A, I>
): Effect.fn.Return<A, UpstreamFailed, HttpClient.HttpClient> {
  const client = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)

  return yield* client.execute(request).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
    Effect.timeout(timeout),
    // Another server must not get the key. `error` would say so more plainly, and Workers refuse it.
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
    Effect.tapError((error) =>
      Effect.logWarning(
        `${service} failed`,
        HttpClientError.isHttpClientError(error) ? error.response?.status ?? error.reason._tag : error._tag
      )
    ),
    Effect.mapError(() => new UpstreamFailed({ service }))
  )
})
