import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as Layer from "effect/Layer"

import { TooManyRequests } from "./problems.ts"

/** Counts what each visitor asks, so nobody uses up the keys. */
export class Visitors extends Context.Service<Visitors, {
  /** Whether this visitor may ask once more. */
  readonly admit: (visitor: string) => Effect.Effect<boolean>
}>()("portfolio-api/Visitors") {}

export class LimitVisitors extends HttpApiMiddleware.Service<LimitVisitors>()("portfolio-api/LimitVisitors", {
  error: TooManyRequests
}) {}

export const layer = Layer.effect(
  LimitVisitors,
  Effect.map(Visitors, ({ admit }) => (httpEffect) =>
    Effect.gen(function*() {
      const { headers } = yield* HttpServerRequest.HttpServerRequest
      // Cloudflare sets it, and a visitor cannot.
      if (!(yield* admit(headers["cf-connecting-ip"] ?? "local"))) return yield* new TooManyRequests({})

      return yield* httpEffect
    }))
)
