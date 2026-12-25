import { Awakened } from "@awakened-fun/sdk/effect/Awakened"
import type * as Nft from "@awakened-fun/sdk/Nft"
import * as NftSource from "@awakened-fun/widget/NftSource"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Hash from "effect/Hash"
import * as Result from "effect/Result"

import { pathOf } from "../pictures/links.ts"
import * as Alchemy from "../providers/Alchemy.ts"
import * as OpenSea from "../providers/OpenSea.ts"
import { Settings } from "../Settings.ts"
import { byChain, idOf, type Token } from "../token.ts"
import { isSameFile, type Look, lookOfNft, type Shown } from "./Look.ts"
import { LookCache } from "./LookCache.ts"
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

// The token URI is a part of the name, so a reveal that changes it is found under a new one at once.
const keyOf = (token: Token, linkHash: string): string => `v2:${idOf(token)}:${linkHash}`

const hashOf = (text: string): string => (Hash.string(text) >>> 0).toString(36)
const linkHashOf = (tokenUri: string | undefined): string => tokenUri === undefined ? "none" : hashOf(tokenUri)

/** Names an NFT's picture as it is now. A link with it leads to that picture only, so it can be kept for long. */
const versionOf = (linkHash: string, { pictures }: Look): string => `${linkHash}-${hashOf(pictures.join(" "))}`

/** A look, and the version of its picture. */
export interface Found {
  readonly look: Look
  readonly version: string
}

/** Whether a provider has seen what the contract says now. One that knows a name but no picture has not read the metadata yet. */
const isCurrent = ({ look, tokenUri }: Shown, now: string | undefined): boolean => {
  if (look === null) return false
  if (now === undefined) return true
  if (look.pictures.length === 0) return false
  if (tokenUri === null) return true

  // The file behind a link of its own can have changed, and one that says "not revealed" is the likeliest to have.
  return isSameFile(tokenUri, now) && (!look.isUnrevealed || pathOf(now) !== undefined)
}

const secondsOf = (tokenUri: string | undefined, { isUnrevealed }: Look): number =>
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
  if (tokens.length === 0) return new Map<string, Look | null>()
  const awakened = yield* Awakened
  const nfts = yield* Effect.tryPromise((signal) => NftSource.read(awakened, { nfts: tokens, signal })).pipe(
    Effect.timeout(readTimeout),
    Effect.orElseSucceed(() => [])
  )

  return new Map(Arr.map(nfts, (nft) => [idOf(nft), lookOfNft(nft)]))
})

/**
 * How NFTs look now, by their ID. The contracts say where each NFT's metadata is, and a provider's answer counts only when it is from
 * there. OpenSea is asked first when there is a key, then Alchemy, then the metadata itself.
 */
export const readLooks = Effect.fn("readLooks")(function*(
  tokens: ReadonlyArray<Asked>,
  options: {
    /** What a provider said when it listed them, so it is not asked twice. */
    readonly given?: ReadonlyArray<Shown> | undefined
    /** Spares OpenSea, whose limit is low. */
    readonly isWithoutOpenSea?: boolean | undefined
  } = {}
) {
  const { alchemyKey, openSeaKey } = yield* Settings
  const cache = yield* LookCache
  const uris = yield* readTokenUris(tokens)
  const uriOf = (token: Token) => uris.get(idOf(token))
  const cached = yield* cache.read(Arr.map(tokens, (token) => keyOf(token, linkHashOf(uriOf(token)))))
  const [hits, missed] = Arr.partition(tokens, (token) => {
    const entry = cached.get(keyOf(token, linkHashOf(uriOf(token))))

    return entry === undefined ? Result.fail(token) : Result.succeed([idOf(token), entry.look] as const)
  })
  const read = new Map<string, { readonly look: Look | null; readonly seconds: number }>()
  const old = new Map<string, Look>()
  const missing = () => Arr.filter(missed, (token) => !read.has(idOf(token)))

  const accept = (token: Token, look: Look) => read.set(idOf(token), { look, seconds: secondsOf(uriOf(token), look) })
  const take = (answers: ReadonlyMap<string, Shown>) => {
    for (const token of missing()) {
      const shown = answers.get(idOf(token))
      if (shown === undefined || shown.look === null) continue
      if (isCurrent(shown, uriOf(token))) accept(token, shown.look)
      // The contract has a new link, so a placeholder from the one before is wrong for sure.
      else if (!shown.look.isUnrevealed && !old.has(idOf(token))) old.set(idOf(token), shown.look)
    }
  }

  take(byId(options.given ?? []))
  if (openSeaKey !== null && options.isWithoutOpenSea !== true) {
    take(yield* readProvider(missing(), (chain, group) => OpenSea.readNfts(openSeaKey, chain, group)))
  }
  take(yield* readProvider(missing(), (chain, group) => Alchemy.readNfts(alchemyKey, chain, group)))

  const fromContracts = yield* readContracts(
    Arr.take(Arr.filter(missing(), (token) => uriOf(token) !== undefined), maxReads)
  )
  for (const token of missing()) {
    const look = fromContracts.get(idOf(token)) ?? null
    if (look === null) read.set(idOf(token), { look: old.get(idOf(token)) ?? null, seconds: soon })
    else accept(token, look)
  }

  yield* cache.write(Arr.flatMap(missed, (token) => {
    const found = read.get(idOf(token))

    return found === undefined
      ? []
      : [{ key: keyOf(token, linkHashOf(uriOf(token))), entry: { look: found.look }, seconds: found.seconds }]
  }))

  const looks = new Map([...hits, ...Arr.map([...read], ([id, { look }]) => [id, look] as const)])

  return new Map(Arr.flatMap(tokens, (token): ReadonlyArray<readonly [string, Found]> => {
    const look = looks.get(idOf(token)) ?? null

    return look === null ? [] : [[idOf(token), { look, version: versionOf(linkHashOf(uriOf(token)), look) }]]
  }))
})

/**
 * The look with this version of the picture, or `undefined` when it is no longer kept. It asks neither the chain nor a provider, because a
 * page loads a hundred pictures at once.
 */
export const readVersion = Effect.fn("readVersion")(function*(token: Token, version: string) {
  const cache = yield* LookCache
  const linkHash = version.split("-")[0] ?? ""
  const key = keyOf(token, linkHash)
  const look = (yield* cache.read([key])).get(key)?.look ?? null

  return look !== null && versionOf(linkHash, look) === version ? look : undefined
})
