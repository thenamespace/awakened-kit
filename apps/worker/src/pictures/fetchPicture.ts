import { Awakened } from "@awakened-fun/sdk/effect/Awakened"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as Stream from "effect/Stream"

import { kindOf } from "./kindOf.ts"

export interface Picture {
  readonly bytes: Uint8Array<ArrayBuffer>
  readonly type: string
}

// The free IPFS gateway is slow with large files.
const timeout = "20 seconds"
const maxBytes = 10_000_000

const alchemyCdn = "https://nft2-cdn.alchemy.com/"

/** Alchemy's server makes a picture smaller when its link asks for it. Nothing promises that, so the full one comes after it. */
const smallerFirst = (link: string, size: number): ReadonlyArray<string> =>
  link.startsWith(alchemyCdn) && !link.includes("/cdn-cgi/")
    ? [
      `${alchemyCdn}cdn-cgi/image/width=${size},height=${size},fit=scale-down,format=auto,anim=false/${
        link.slice(alchemyCdn.length)
      }`,
      link
    ]
    : [link]

const read = Effect.fnUntraced(function*(link: string) {
  const client = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
  const response = yield* client.execute(
    // Every browser can show WebP, and the answer is kept for all of them.
    HttpClientRequest.get(link, { headers: { accept: "image/webp,image/*;q=0.8" } })
  )
  let length = 0
  const chunks = yield* response.stream.pipe(
    // A server may not say how long the file is, or lie.
    Stream.takeWhile((chunk) => {
      length += chunk.byteLength

      return length <= maxBytes
    }),
    Stream.runCollect
  )
  if (length > maxBytes) return yield* Effect.fail("too large")
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  const type = kindOf(bytes)

  return type === undefined ? yield* Effect.fail("not a picture") : { bytes, type }
}, Effect.timeout(timeout))

/**
 * The first of an NFT's links that leads to a picture, at most `size` pixels wide and high where its server can do that. `null` when none
 * does. The links come from a provider or a contract, never from a visitor.
 */
export const fetchPicture = Effect.fn("fetchPicture")(function*(links: ReadonlyArray<string>, size: number) {
  const { config: { gateways } } = yield* Awakened
  const urls = Arr.flatMap(links, (link) =>
    smallerFirst(
      link.replace(/^ipfs:\/\//iu, `${gateways.ipfs}/ipfs/`).replace(/^ar:\/\//iu, `${gateways.arweave}/`),
      size
    ))
  for (const url of Arr.filter(urls, (url) => url.startsWith("https://"))) {
    const picture = yield* Effect.orElseSucceed(read(url), () => null)
    if (picture !== null) return picture satisfies Picture
  }

  return null
})
