import * as Data from "effect/Data"
import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"

const timeout = 10_000

/**
 * Something on a server that did not load.
 *
 * @internal
 */
export class LoadFailure extends Data.TaggedError("LoadFailure")<{
  /** What the server answered, when it did. */
  readonly status?: number | undefined
  readonly detail?: string | undefined
  readonly cause?: unknown
  /** Whether it is larger than the caller takes. Asking again gives the same. */
  readonly isTooLarge?: boolean | undefined
}> {}

// A CIDv0 (`Qm…`, 46 characters) or a base32 CIDv1 (`bafy…`) without a scheme.
const bareCid = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{58,})(\/.*)?$/u

/**
 * The URL something is fetched from, or `undefined` for one the SDK does not load.
 *
 * @internal
 */
export const toHttpsUrl = (url: string, gateways: Awakened.Awakened.Config["gateways"]): string | undefined => {
  if (/^https:/iu.test(url)) return url

  const ipfs = /^ipfs:\/\/(?:ipfs\/)?(.+)$/iu.exec(url)
  if (ipfs !== null) return `${gateways.ipfs}/ipfs/${ipfs[1]}`

  const ipns = /^ipns:\/\/(?:ipns\/)?(.+)$/iu.exec(url)
  if (ipns !== null) return `${gateways.ipfs}/ipns/${ipns[1]}`

  const arweave = /^ar:\/\/(.+)$/iu.exec(url)
  if (arweave !== null) return `${gateways.arweave}/${arweave[1]}`

  return bareCid.test(url) ? `${gateways.ipfs}/ipfs/${url}` : undefined
}

/**
 * An answer's body, or `undefined` when it has more than `maxBytes`. It stops there, whatever length the server announced.
 *
 * @internal
 */
export const readBytes = async (response: Response, maxBytes: number): Promise<Uint8Array | undefined> => {
  if (response.body === null) return new Uint8Array()

  const reader = response.body.getReader()
  const chunks: Array<Uint8Array> = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break

    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()

      return undefined
    }
    chunks.push(value)
  }

  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }

  return bytes
}

/**
 * What a server has at an `https:` URL, within limits that keep a hostile one from filling memory or holding a page.
 *
 * @internal
 */
export const loadBytes = Effect.fnUntraced(function*(
  { config }: Awakened.Awakened,
  url: string,
  options: {
    readonly maxBytes: number
    readonly accept: string
    /** Fails for a redirect instead of following it. */
    readonly noRedirect?: boolean | undefined
  }
): Effect.fn.Return<Uint8Array, LoadFailure> {
  const { accept, maxBytes, noRedirect = false } = options
  const { bytes, response } = yield* Effect.tryPromise({
    // The signal cancels the body too, so it is read here.
    try: (signal) =>
      config.fetch(url, { headers: { accept }, redirect: noRedirect ? "manual" : "follow", signal }).then(
        async (response) => ({ response, bytes: response.ok ? await readBytes(response, maxBytes) : undefined })
      ),
    catch: (cause) => new LoadFailure({ cause })
  }).pipe(
    Effect.timeoutOrElse({
      duration: timeout,
      orElse: () => Effect.fail(new LoadFailure({ detail: "no answer within 10 seconds" }))
    })
  )
  if (!response.ok) return yield* new LoadFailure({ status: response.status })
  if (bytes === undefined) {
    return yield* new LoadFailure({ detail: `it is larger than ${maxBytes / 1024} KB`, isTooLarge: true })
  }

  return bytes
})
