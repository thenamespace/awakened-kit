import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as OpenApi from "effect/http-api/OpenApi"
import * as Schema from "effect/Schema"

import { Freshness, KeepFresh } from "./Freshness.ts"
import { Holdings, OneAgent, Owned, Portfolio, Value } from "./models.ts"
import { Address, ChainId, ChainsCursor, Collections, Size, Token, Version } from "./params.ts"
import { NoPicture, NotAvailable, NotFound, UpstreamFailed } from "./problems.ts"
import { Allowance, LimitVisitors } from "./Visitors.ts"

const page = { chainId: Schema.optional(ChainId), cursor: Schema.optional(Schema.String) }

const Limit = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))

const selection = {
  chainId: page.chainId,
  collections: Schema.optional(Collections),
  cursor: Schema.optional(ChainsCursor)
}

const minute = { fresh: 60, stale: 300 }

const Wallets = HttpApiGroup.make("wallets").add(
  HttpApiEndpoint.get("portfolio", "/v1/portfolio/:address", {
    params: { address: Address },
    query: { ...page, limit: Schema.optional(Limit) },
    success: Portfolio,
    error: UpstreamFailed
  })
    .annotate(Freshness, minute)
    .annotate(
      OpenApi.Description,
      "The awakened NFTs a wallet holds now, the newest agent first, 30 on a page. The chain confirms each of them. One that was woken a few minutes ago can be missing."
    ),
  HttpApiEndpoint.get("value", "/v1/portfolio/:address/value", {
    params: { address: Address },
    success: Value,
    error: [UpstreamFailed, NotAvailable]
  })
    .annotate(Freshness, { fresh: 300, stale: 3600 })
    .annotate(
      OpenApi.Description,
      "What everything in the wallet is worth in US dollars, as OpenSea estimates it. Not only the awakened NFTs."
    ),
  HttpApiEndpoint.get("nfts", "/v1/nfts/:address", {
    params: { address: Address },
    query: selection,
    success: Owned,
    error: UpstreamFailed
  })
    .annotate(Freshness, minute)
    .annotate(
      OpenApi.Description,
      "The NFTs a wallet holds, awake or not, without what Alchemy takes for spam. `collections` limits it to 45 contracts at most, as in `1:0x…,8453:0x…`: send it with the cursor too."
    ),
  HttpApiEndpoint.get("sleeping", "/v1/sleeping/:address", {
    params: { address: Address },
    query: selection,
    success: Owned,
    error: UpstreamFailed
  })
    .annotate(Freshness, minute)
    .annotate(
      OpenApi.Description,
      "The same without those that have an agent."
    )
)

const Agents = HttpApiGroup.make("agents").add(
  HttpApiEndpoint.get("agent", "/v1/agents/:chainId/:contract/:tokenId", {
    params: Token,
    success: OneAgent,
    error: [NotFound, UpstreamFailed]
  })
    .annotate(Freshness, minute)
    .annotate(
      OpenApi.Description,
      "One NFT and its agent: who holds it, its wallet, where it gets paid and its ENS name. `agent` is null when it is not awake."
    ),
  HttpApiEndpoint.get("holdings", "/v1/agents/:chainId/:contract/:tokenId/holdings", {
    params: Token,
    query: { cursor: Schema.optional(Schema.String) },
    success: Holdings,
    error: [NotFound, UpstreamFailed]
  })
    .annotate(Freshness, minute)
    .annotate(
      OpenApi.Description,
      "The tokens in the NFT's own wallet. Anybody can send a token with any name there: one without a price is worth nothing until proven."
    )
)

const Images = HttpApiGroup.make("images").add(
  HttpApiEndpoint.get("image", "/v1/images/:chainId/:contract/:tokenId", {
    params: Token,
    query: { v: Schema.optional(Version), size: Schema.optional(Size) },
    success: Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array({ contentType: "image/*" })),
    error: NoPicture
  })
    .annotate(Freshness, { fresh: 86_400, stale: 604_800 })
    .annotate(Allowance, "pictures")
    .annotate(
      OpenApi.Description,
      "An NFT's picture, for a website that draws on it: the servers of some do not let one read them. The other answers link here where it is needed. `v` names the picture, so a reveal has another link."
    )
)

export class Api extends HttpApi.make("portfolio")
  .add(Wallets)
  .add(Agents)
  .add(Images)
  .middleware(KeepFresh)
  .middleware(LimitVisitors)
  .middleware(HttpApiMiddleware.ProblemDetails)
  .annotateMerge(
    OpenApi.annotations({
      title: "Awakened portfolio API",
      description:
        "Which NFTs of a wallet are awake, and how they look now. Ethereum (1), Base (8453) and Robinhood Chain (4663)."
    })
  )
{}
