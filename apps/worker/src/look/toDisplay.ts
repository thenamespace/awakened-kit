import * as Effect from "effect/Effect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"

import type { Display } from "../api/models.ts"
import { isReadable } from "../pictures/links.ts"
import type { Token } from "../token.ts"
import { idOf } from "../token.ts"
import type { Found } from "./Looks.ts"

/**
 * What an answer says of a look. A picture that a website cannot read goes through this API, on the host that was asked. The type says a
 * request has only a path: on Workers it is the web's, with the whole URL.
 */
export const displays = Effect.map(HttpServerRequest.HttpServerRequest, ({ source }) => {
  const { origin } = new URL((source as Request).url)

  return (looks: ReadonlyMap<string, Found>, token: Token): Display | null => {
    const found = looks.get(idOf(token))
    if (found === undefined) return null
    const { look: { pictures, thumbnail, ...look }, version } = found
    const readable = pictures.find(isReadable)
    const through = (size: number) =>
      pictures.length === 0
        ? null
        : `${origin}/v1/images/${token.chainId}/${token.address}/${token.tokenId}?v=${version}&size=${size}`

    return { ...look, image: readable ?? through(720), thumbnail: thumbnail ?? readable ?? through(256) }
  }
})
