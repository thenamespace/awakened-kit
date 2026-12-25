import { Awakened } from "@awakened-fun/sdk/effect/Awakened"
import type * as Nft from "@awakened-fun/sdk/Nft"
import * as NftSource from "@awakened-fun/widget/NftSource"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Hash from "effect/Hash"
import * as Result from "effect/Result"

import type { Display } from "../api/models.ts"
import * as Alchemy from "../providers/Alchemy.ts"
import * as OpenSea from "../providers/OpenSea.ts"
import { Settings } from "../Settings.ts"
import { byChain, idOf, type Token } from "../token.ts"
import { DisplayCache } from "./DisplayCache.ts"
import { displayOfNft, type Shown } from "./fromMetadata.ts"
import { readTokenUris } from "./tokenUris.ts"

type Asked = Token & { readonly standard: Nft.Standard | null }

// A page with more than this many NFTs the providers are wrong about shows the rest as the providers do, and is right the next time.
const maxReads = 30
const readTimeout = "10 seconds"

const day = 86_400
const hour = 3600
const minutes = 300
// The shortest KV allows.
const soon = 60

const pathOf = (link: string): string | undefined =>
  /^(?:(?:ipfs|ar):\/\/(?:ipfs\/)?|https:\/\/[^/]+\/ipfs\/)(.+)$/iu.exec(link)?.[1]

const isSame = (a: string, b: string): boolean => a === b || (pathOf(a) !== undefined && pathOf(a) === pathOf(b))

// The token URI is a part of the name, so a reveal that changes it is found under a new one at once.
const keyOf = (token: Token, tokenUri: string | undefined): string =>
  `v1:${idOf(token)}:${tokenUri === undefined ? "none" : Hash.string(tokenUri)}`

/** Whether a provider has seen what the contract says now. */
const isCurrent = ({ display, tokenUri }: Shown, now: string | undefined): boolean => {
  if (display === null) return false
  if (now === undefined || tokenUri === null) return true

  // The file behind a link of its own can have changed, and one that says "not revealed" is the likeliest to have.
  return isSame(tokenUri, now) && (!display.isUnrevealed || pathOf(now) !== undefined)
}

const secondsOf = (tokenUri: string | undefined, { isUnrevealed }: Display): number =>
  tokenUri !== undefined && pathOf(tokenUri) !== undefined ? day : isUnrevealed ? minutes : hour

const byId = (answers: ReadonlyArray<Shown>) => new Map(Arr.map(answers, (shown) => [shown.id, shown] as const))

const readProvider = <R>(
  tokens: ReadonlyArray<Asked>,
  read: (
    chain: ReturnType<typeof byChain>[number][0],
    tokens: ReadonlyArray<Token>
  ) => Effect.Effect<ReadonlyArray<Shown>, unknown, R>
) =>
  Effect.map(
    Effect.forEach(
      byChain(tokens),
      ([chain, group]) => Effect.orElseSucceed(read(chain, group), () => []),
      { concurrency: "unbounded" }
    ),
    (answers) => byId(Arr.flatten(answers))
  )

const readContracts = Effect.fnUntraced(function*(tokens: ReadonlyArray<Asked>) {
  if (tokens.length === 0) return new Map<string, Display | null>()
  const awakened = yield* Awakened
  const nfts = yield* Effect.tryPromise((signal) => NftSource.read(awakened, { nfts: tokens, signal })).pipe(
    Effect.timeout(readTimeout),
    Effect.orElseSucceed(() => [])
  )

  return new Map(Arr.map(nfts, (nft) => [idOf(nft), displayOfNft(nft)]))
})

/**
 * How NFTs look now, by their ID. The contracts say where each NFT's metadata is, and a provider's answer counts only when it is from
 * there. OpenSea is asked first when there is a key, then Alchemy, then the metadata itself.
 */
export const readDisplays = Effect.fn("readDisplays")(function*(
  tokens: ReadonlyArray<Asked>,
  // What a provider said when it listed them, so it is not asked twice.
  given: ReadonlyArray<Shown> = []
) {
  const { alchemyKey, openSeaKey } = yield* Settings
  const cache = yield* DisplayCache
  const uris = yield* readTokenUris(tokens)
  const uriOf = (token: Token) => uris.get(idOf(token))
  const cached = yield* cache.read(Arr.map(tokens, (token) => keyOf(token, uriOf(token))))
  const [hits, missed] = Arr.partition(tokens, (token) => {
    const entry = cached.get(keyOf(token, uriOf(token)))

    return entry === undefined ? Result.fail(token) : Result.succeed([idOf(token), entry.display] as const)
  })
  const read = new Map<string, { readonly display: Display | null; readonly seconds: number }>()
  const old = new Map<string, Display>()
  const missing = () => Arr.filter(missed, (token) => !read.has(idOf(token)))

  const accept = (token: Token, display: Display) =>
    read.set(idOf(token), { display, seconds: secondsOf(uriOf(token), display) })
  const take = (answers: ReadonlyMap<string, Shown>) => {
    for (const token of missing()) {
      const shown = answers.get(idOf(token))
      if (shown === undefined || shown.display === null) continue
      if (isCurrent(shown, uriOf(token))) accept(token, shown.display)
      // The contract has a new link, so a placeholder from the one before is wrong for sure.
      else if (!shown.display.isUnrevealed && !old.has(idOf(token))) old.set(idOf(token), shown.display)
    }
  }

  take(byId(given))
  if (openSeaKey !== null) {
    take(yield* readProvider(missing(), (chain, group) => OpenSea.readNfts(openSeaKey, chain, group)))
  }
  take(yield* readProvider(missing(), (chain, group) => Alchemy.readNfts(alchemyKey, chain, group)))

  const fromContracts = yield* readContracts(
    Arr.take(Arr.filter(missing(), (token) => uriOf(token) !== undefined), maxReads)
  )
  for (const token of missing()) {
    const display = fromContracts.get(idOf(token)) ?? null
    if (display === null) read.set(idOf(token), { display: old.get(idOf(token)) ?? null, seconds: soon })
    else accept(token, display)
  }

  yield* cache.write(Arr.flatMap(missed, (token) => {
    const found = read.get(idOf(token))

    return found === undefined
      ? []
      : [{ key: keyOf(token, uriOf(token)), entry: { display: found.display }, seconds: found.seconds }]
  }))

  return new Map([...hits, ...Arr.map([...read], ([id, { display }]) => [id, display] as const)])
})
