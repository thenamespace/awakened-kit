import { Awakened } from "@awakened-fun/sdk/effect/Awakened"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { Api } from "../api/Api.ts"
import { NoPicture } from "../api/problems.ts"
import { makeClient } from "../client.ts"
import { readLooks, readVersion } from "../look/Looks.ts"
import { fetchPicture } from "../pictures/fetchPicture.ts"
import { idOf } from "../token.ts"

const headers = {
  "x-content-type-options": "nosniff",
  "cross-origin-resource-policy": "cross-origin",
  // An SVG can have scripts in it, and somebody can open it here as a page.
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox"
}

export const layer = HttpApiBuilder.group(Api, "images", (handlers) =>
  handlers.handleAll({
    image: Effect.fn(function*({ params: { chainId, contract, tokenId }, query }) {
      const token = { chainId, address: contract, tokenId, standard: null }
      const kept = query.v === undefined ? undefined : yield* readVersion(token, query.v)
      const now = kept === undefined
        // OpenSea's own pictures are never linked through here.
        ? (yield* readLooks([token], { isWithoutOpenSea: true })).get(idOf(token))
        : { look: kept, version: query.v }
      const picture = now === undefined ? null : yield* fetchPicture(now.look.pictures, Number(query.size ?? 720))
      if (picture === null) return yield* new NoPicture({})

      return HttpServerResponse.uint8Array(picture.bytes, {
        contentType: picture.type,
        // The link asked for another picture than there is now.
        headers: now?.version === query.v ? headers : { ...headers, "cache-control": "public, max-age=60" }
      })
    }, Effect.provideServiceEffect(Awakened, makeClient))
  }))
