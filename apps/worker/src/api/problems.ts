import * as HttpApiError from "effect/http-api/HttpApiError"
import * as Schema from "effect/Schema"

export const Service = Schema.Literals(["adapterscan", "alchemy", "chain", "opensea"])

/** A service the API asks did not help. The same request can work a moment later. */
export class UpstreamFailed extends HttpApiError.Problem<UpstreamFailed>()("UpstreamFailed", {
  type: "about:blank",
  status: 502,
  title: "A service this API depends on did not answer."
}, { service: Service }) {}

export class TooManyRequests extends HttpApiError.Problem<TooManyRequests>()("TooManyRequests", {
  type: "about:blank",
  status: 429,
  title: "Too many requests. Try again in a minute."
}) {}

export class NotAvailable extends HttpApiError.Problem<NotAvailable>()("NotAvailable", {
  type: "about:blank",
  status: 501,
  title: "This server has no OpenSea key, which this answer needs."
}) {}

export class NotFound extends HttpApiError.Problem<NotFound>()("NotFound", {
  type: "about:blank",
  status: 404,
  title: "The contract has no such NFT, or none that can have an agent."
}) {}

export class NoPicture extends HttpApiError.Problem<NoPicture>()("NoPicture", {
  type: "about:blank",
  status: 404,
  title: "This NFT has no picture that can be shown."
}) {}
