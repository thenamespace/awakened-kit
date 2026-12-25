import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"

/** How long an endpoint's answer may be kept, and how much longer an old one may be shown while a new one loads, in seconds. */
export class Freshness extends Context.Service<Freshness, { readonly fresh: number; readonly stale: number }>()(
  "worker/Freshness"
) {}

/** Says in each answer how long to keep it. */
export class KeepFresh extends HttpApiMiddleware.Service<KeepFresh>()("worker/KeepFresh") {}

export const layer = Layer.succeed(KeepFresh, (httpEffect, { endpoint }) =>
  Effect.map(httpEffect, (response) => {
    // One that knows better, such as a picture that is about to change.
    if (response.headers["cache-control"] !== undefined) return response
    const { fresh, stale } = Context.get(endpoint.annotations as Context.Context<Freshness>, Freshness)

    return HttpServerResponse.setHeader(
      response,
      "cache-control",
      `public, max-age=${fresh}, stale-while-revalidate=${stale}`
    )
  }))
