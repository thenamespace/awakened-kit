import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpApiScalar from "effect/http-api/HttpApiScalar"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as Scheduler from "effect/Scheduler"

import { Api } from "./api/Api.ts"
import * as Freshness from "./api/Freshness.ts"
import * as Visitors from "./api/Visitors.ts"
import * as Agents from "./handlers/agents.ts"
import * as Images from "./handlers/images.ts"
import * as Wallets from "./handlers/wallets.ts"
import type { LookCache } from "./look/LookCache.ts"
import type { Settings } from "./Settings.ts"

const Endpoints = HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" }).pipe(
  Layer.provide([Wallets.layer, Agents.layer, Images.layer]),
  Layer.provide([Freshness.layer, Visitors.layer, HttpApiMiddleware.layerProblemDetails({ includeDetails: true })])
)

const Routes = Layer.mergeAll(
  Endpoints,
  HttpApiScalar.layerCdn(Api),
  HttpRouter.add("GET", "/", HttpServerResponse.redirect("/docs")),
  // Any website may read it, and it sends no cookies.
  HttpRouter.cors()
)

// On Workers a timer belongs to the request that set it, so one request cannot wait for another's.
const SyncScheduler = Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler("sync"))

/** The whole API, on what it is deployed with. */
export const makeApp = (
  deployed: Layer.Layer<LookCache | Settings | Visitors.Visitors>
): (request: Request) => Promise<Response> => {
  const { handler } = HttpRouter.toWebHandler(
    Routes.pipe(
      HttpRouter.provideRequest(Layer.merge(deployed, FetchHttpClient.layer)),
      Layer.provide([deployed, HttpServer.layerServices]),
      Layer.provideMerge(SyncScheduler)
    )
  )

  return async (request) => {
    const response = await handler(request)
    // Workers Cache keeps an answer that says nothing for hours, errors too.
    if (!response.headers.has("cache-control")) response.headers.set("cache-control", "no-store")

    return response
  }
}
