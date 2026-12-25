import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as Layer from "effect/Layer"

import { TooManyRequests } from "./problems.ts"

/** What an endpoint counts as. A page loads a hundred pictures at once, so they have a limit of their own. */
export type Allowance = "answers" | "pictures"
export const Allowance = Context.Reference<Allowance>("worker/Allowance", { defaultValue: () => "answers" })

/** Counts what each visitor asks, so nobody uses up the keys. */
export class Visitors extends Context.Service<Visitors, {
  /** Whether this visitor may ask once more. */
  readonly admit: (visitor: string, allowance: Allowance) => Effect.Effect<boolean>
}>()("worker/Visitors") {}

export class LimitVisitors extends HttpApiMiddleware.Service<LimitVisitors>()("worker/LimitVisitors", {
  error: TooManyRequests
}) {}

export const layer = Layer.effect(
  LimitVisitors,
  Effect.map(Visitors, ({ admit }) => (httpEffect, { endpoint }) =>
    Effect.gen(function*() {
      const { headers } = yield* HttpServerRequest.HttpServerRequest
      // Cloudflare sets it, and a visitor cannot.
      const visitor = headers["cf-connecting-ip"] ?? "local"
      if (!(yield* admit(visitor, Context.get(endpoint.annotations, Allowance)))) return yield* new TooManyRequests({})

      return yield* httpEffect
    }))
)
